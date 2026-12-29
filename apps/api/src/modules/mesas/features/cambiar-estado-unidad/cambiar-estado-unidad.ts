/**
 * SLICE #16 — cambiar-estado-unidad (ADMIN y OPERADOR)
 *   PATCH /api/v1/admin/mesas/:id/estado     una mesa SUELTA
 *   PATCH /api/v1/admin/uniones/:id/estado   una unión
 *   { "desde": "LIBRE", "estado": "OCUPADA" }
 *
 * Igual que el cambio de estado de un pedido (slice #10, ADR-20):
 *
 * 1. LA MÁQUINA DE ESTADOS (§2.3): OCUPADA → RESERVADA no existe → 409
 *    TRANSICION_INVALIDA, sin tocar la base de datos.
 *
 * 2. COMPARA Y CAMBIA en una sola sentencia:
 *      UPDATE ... SET estado = :estado WHERE id = :id AND estado = :desde
 *    Si la anfitriona marca la M4 como ocupada justo cuando otro dispositivo la
 *    reservó, el segundo cambio no se aplica a ciegas: responde 409
 *    MESA_DESACTUALIZADA con el estado real.
 *
 * Una mesa UNIDA no tiene estado propio (ADR-28): se cambia su unión → 409
 * MESA_UNIDA. Repetir un cambio ya hecho responde 200 (doble toque).
 */
import {
  type CambioEstadoMesa,
  cambioEstadoMesaSchema,
  type EstadoMesa,
  puedeTransicionarMesa,
  siguientesEstadosMesa,
  type UnidadDeServicio,
} from '@restaurante/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { mesas, uniones } from '../../../../db/schema/mesas';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { leerUnidades, leerUnion } from '../../consultas';
import { mesaNoEncontrada, NOMBRE_DE_ESTADO, unionNoEncontrada } from '../../errores';
import { parametroIdSchema } from '../../parametros';

function validarTransicion(entrada: unknown): CambioEstadoMesa {
  const cambio = cambioEstadoMesaSchema.parse(entrada);
  if (!puedeTransicionarMesa(cambio.desde, cambio.estado)) {
    throw new ErrorDeAplicacion(
      409,
      'TRANSICION_INVALIDA',
      `Una mesa ${NOMBRE_DE_ESTADO[cambio.desde]} no puede pasar a ${NOMBRE_DE_ESTADO[cambio.estado]}.`,
      { ...cambio, permitidos: siguientesEstadosMesa(cambio.desde) },
    );
  }
  return cambio;
}

const desactualizada = (estadoActual: EstadoMesa) =>
  new ErrorDeAplicacion(
    409,
    'MESA_DESACTUALIZADA',
    `Alguien cambió esta mesa mientras la mirabas: ahora está ${NOMBRE_DE_ESTADO[estadoActual]}. Revísala antes de seguir.`,
    { estadoActual },
  );

export async function cambiarEstadoMesa(
  db: BaseDeDatos,
  id: number,
  entrada: unknown,
): Promise<UnidadDeServicio> {
  const { desde, estado } = validarTransicion(entrada);
  const laMesa = and(eq(mesas.id, id), eq(mesas.activa, true));

  // Compara y cambia: solo si sigue suelta y en el estado que se veía
  const [cambiada] = await db
    .update(mesas)
    .set({ estado })
    .where(and(laMesa, isNull(mesas.unionId), eq(mesas.estado, desde)))
    .returning({ id: mesas.id });

  // No cambió: ¿por qué? (esta lectura ya no decide nada, solo explica)
  const [unidad] = await leerUnidades(db, laMesa);
  if (!unidad) throw mesaNoEncontrada();
  if (cambiada) return unidad;
  if (unidad.tipo === 'UNION') {
    throw new ErrorDeAplicacion(
      409,
      'MESA_UNIDA',
      `Esta mesa está unida en ${unidad.nombre}: cambia el estado de la unión.`,
      { unionId: unidad.id },
    );
  }
  if (unidad.estado === estado) return unidad; // doble toque: misión cumplida
  throw desactualizada(unidad.estado);
}

export async function cambiarEstadoUnion(
  db: BaseDeDatos,
  id: number,
  entrada: unknown,
): Promise<UnidadDeServicio> {
  const { desde, estado } = validarTransicion(entrada);

  const [cambiada] = await db
    .update(uniones)
    .set({ estado })
    .where(and(eq(uniones.id, id), eq(uniones.estado, desde)))
    .returning({ id: uniones.id });

  const unidad = await leerUnion(db, id);
  if (!unidad) throw unionNoEncontrada();
  if (cambiada || unidad.estado === estado) return unidad;
  throw desactualizada(unidad.estado);
}

export function registrarCambiarEstadoUnidad(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  const personal = { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') };

  app.patch('/api/v1/admin/mesas/:id/estado', personal, (request) => {
    const { id } = parametroIdSchema.parse(request.params);
    return cambiarEstadoMesa(db, id, request.body);
  });

  app.patch('/api/v1/admin/uniones/:id/estado', personal, (request) => {
    const { id } = parametroIdSchema.parse(request.params);
    return cambiarEstadoUnion(db, id, request.body);
  });
}
