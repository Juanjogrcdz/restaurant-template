/**
 * SLICE #17 — unir-y-separar (ADMIN y OPERADOR)
 *   POST   /api/v1/admin/uniones       { "mesaIds": [2, 4] }  → la unión "M2-M4"
 *   DELETE /api/v1/admin/uniones/:id   separa: cada mesa vuelve a estar suelta
 *
 * Reglas (docs/ESPECIFICACION_APP.md §2.4):
 *   - Se unen 2 o más mesas activas, sueltas y LIBRES. La unión nace LIBRE:
 *     las mesas se juntan ANTES de sentar al grupo.
 *   - Solo se separa una unión LIBRE: no se desarma la mesa de un grupo
 *     sentado ni la de una reserva.
 *
 * CONDICIÓN DE CARRERA: dos dispositivos unen M2+M4 y M4+M5 al mismo tiempo.
 * Si cada uno solo LEYERA "M4 está suelta", los dos la unirían y la M4 quedaría
 * en dos uniones a la vez. Por eso unir BLOQUEA las filas de sus mesas
 * (FOR UPDATE): el segundo espera a que el primero termine y, al leer de
 * nuevo, la M4 ya está unida → 409. Se bloquean en ORDEN de id: si cada uno
 * bloqueara "sus" mesas en otro orden, podrían quedarse esperándose para
 * siempre (interbloqueo). Mismo patrón que gestionar-usuarios (ADR-19).
 */
import { type UnidadDeServicio, type UnionEntrada, unionEntradaSchema } from '@restaurante/shared';
import { asc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { mesas, uniones } from '../../../../db/schema/mesas';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { enTransaccion } from '../../../../shared/db/transaccion';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { leerUnion } from '../../consultas';
import { mesaNoEncontrada, NOMBRE_DE_ESTADO, unionNoEncontrada } from '../../errores';
import { parametroIdSchema } from '../../parametros';

export function unirMesas(db: BaseDeDatos, entrada: UnionEntrada): Promise<UnidadDeServicio> {
  const { mesaIds } = unionEntradaSchema.parse(entrada);

  return enTransaccion(db, async (tx) => {
    const filas = await tx
      .select({
        id: mesas.id,
        apodo: mesas.apodo,
        activa: mesas.activa,
        estado: mesas.estado,
        unionId: mesas.unionId,
      })
      .from(mesas)
      .where(inArray(mesas.id, mesaIds))
      .orderBy(asc(mesas.id))
      .for('update');

    if (filas.length !== mesaIds.length || filas.some((f) => !f.activa)) {
      throw mesaNoEncontrada();
    }

    const ocupadas = filas.filter((f) => f.unionId !== null || f.estado !== 'LIBRE');
    if (ocupadas.length > 0) {
      const motivo = (f: (typeof filas)[number]) =>
        f.unionId === null
          ? `${f.apodo} está ${NOMBRE_DE_ESTADO[f.estado]}`
          : `${f.apodo} ya está unida`;
      throw new ErrorDeAplicacion(
        409,
        'MESA_NO_DISPONIBLE',
        `Solo se pueden unir mesas sueltas y libres: ${ocupadas.map(motivo).join(', ')}.`,
        { mesas: ocupadas.map((f) => f.id) },
      );
    }

    const [union] = await tx.insert(uniones).values({}).returning({ id: uniones.id });
    await tx.update(mesas).set({ unionId: union!.id }).where(inArray(mesas.id, mesaIds));
    return (await leerUnion(tx, union!.id))!;
  });
}

export async function separarUnion(db: BaseDeDatos, id: number): Promise<void> {
  await enTransaccion(db, async (tx) => {
    // Orden global del módulo: primero las MESAS y después la UNIÓN (ver
    // llevar-mesas.ts). "Llegó" bloquea en ese orden; si separar lo hiciera al
    // revés, los dos podrían esperarse para siempre.
    await tx
      .select({ id: mesas.id })
      .from(mesas)
      .where(eq(mesas.unionId, id))
      .orderBy(asc(mesas.id))
      .for('update');
    // Bloquea la unión: si alguien la ocupa en este instante, una de las dos
    // operaciones espera a la otra y decide con el estado verdadero
    const [union] = await tx
      .select({ estado: uniones.estado })
      .from(uniones)
      .where(eq(uniones.id, id))
      .for('update');
    if (!union) throw unionNoEncontrada();
    if (union.estado !== 'LIBRE') {
      throw new ErrorDeAplicacion(
        409,
        'UNION_EN_USO',
        `No se puede separar una unión ${NOMBRE_DE_ESTADO[union.estado]}. Libérala primero.`,
        { estadoActual: union.estado },
      );
    }

    // Primero se sueltan las mesas (la FK no deja borrar una unión con mesas)
    await tx.update(mesas).set({ unionId: null }).where(eq(mesas.unionId, id));
    await tx.delete(uniones).where(eq(uniones.id, id));
  });
}

export function registrarUnirYSeparar(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  const personal = { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') };

  app.post('/api/v1/admin/uniones', personal, async (request, reply) => {
    const unidad = await unirMesas(db, request.body as UnionEntrada);
    return reply.code(201).send(unidad);
  });

  app.delete('/api/v1/admin/uniones/:id', personal, async (request, reply) => {
    const { id } = parametroIdSchema.parse(request.params);
    await separarUnion(db, id);
    return reply.code(204).send();
  });
}
