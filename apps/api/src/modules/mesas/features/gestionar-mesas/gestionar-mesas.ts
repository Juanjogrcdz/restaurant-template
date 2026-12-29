/**
 * SLICE #14 — gestionar-mesas (solo ADMIN)
 *   GET  /api/v1/admin/mesas           todas, también las retiradas
 *   POST /api/v1/admin/mesas           crear (queda al final del salón)
 *   PUT  /api/v1/admin/mesas/:id       apodo, capacidad y activar/retirar
 *   PUT  /api/v1/admin/mesas/orden     reordenar todas de una vez
 *
 * No hay "borrar": una mesa retirada se DESACTIVA. Así una reserva vieja que
 * la mencione no queda apuntando a la nada.
 *
 * Retirar una mesa exige que esté suelta y libre: no se puede quitar del
 * salón la mesa en la que hay gente sentada.
 */
import {
  type MesaAdmin,
  type MesaEntrada,
  mesaEntradaSchema,
  type OrdenMesas,
  ordenMesasSchema,
} from '@restaurante/shared';
import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { mesas } from '../../../../db/schema/mesas';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { esViolacionDeUnicidad } from '../../../../shared/db/errores-postgres';
import { enTransaccion } from '../../../../shared/db/transaccion';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { mesaNoEncontrada } from '../../errores';
import { parametroIdSchema } from '../../parametros';

const columnas = {
  id: mesas.id,
  apodo: mesas.apodo,
  capacidad: mesas.capacidad,
  ordenVisual: mesas.ordenVisual,
  activa: mesas.activa,
  estado: mesas.estado,
  unionId: mesas.unionId,
};

const apodoEnUso = (apodo: string) =>
  new ErrorDeAplicacion(409, 'APODO_EN_USO', `Ya hay una mesa llamada "${apodo}".`, {
    campo: 'apodo',
  });

export function listarMesas(db: BaseDeDatos): Promise<MesaAdmin[]> {
  return db.select(columnas).from(mesas).orderBy(asc(mesas.ordenVisual), asc(mesas.id));
}

export async function crearMesa(db: BaseDeDatos, entrada: MesaEntrada): Promise<MesaAdmin> {
  const { apodo, capacidad, activa } = mesaEntradaSchema.parse(entrada);
  // Sin preguntar antes "¿existe?": si dos personas crean "M9" a la vez, las
  // dos oirían "no existe". Decide el índice único (sin distinguir mayúsculas)
  const [creada] = await db
    .insert(mesas)
    .values({
      apodo,
      capacidad,
      activa,
      // Al final del salón: una más que la última (0 si es la primera)
      ordenVisual: sql`(SELECT COALESCE(MAX(${mesas.ordenVisual}) + 1, 0) FROM ${mesas})`,
    })
    .onConflictDoNothing()
    .returning(columnas);
  if (!creada) throw apodoEnUso(apodo);
  return creada;
}

export async function editarMesa(
  db: BaseDeDatos,
  id: number,
  entrada: MesaEntrada,
): Promise<MesaAdmin> {
  const { apodo, capacidad, activa } = mesaEntradaSchema.parse(entrada);

  // Retirar exige "suelta y libre", comprobado EN la misma sentencia que
  // cambia (compara y cambia, ADR-20): si alguien la ocupa o la une al mismo
  // tiempo, PostgreSQL espera y vuelve a evaluar la condición.
  const sePuedeGuardar = activa
    ? undefined
    : or(eq(mesas.activa, false), and(isNull(mesas.unionId), eq(mesas.estado, 'LIBRE')));

  let editada: MesaAdmin | undefined;
  try {
    [editada] = await db
      .update(mesas)
      .set({ apodo, capacidad, activa })
      .where(and(eq(mesas.id, id), sePuedeGuardar))
      .returning(columnas);
  } catch (error) {
    if (esViolacionDeUnicidad(error, 'mesas_apodo_unico')) throw apodoEnUso(apodo);
    throw error;
  }
  if (editada) return editada;

  // No cambió nada: ¿por qué? (esta lectura solo explica, ya no decide)
  const [actual] = await db.select(columnas).from(mesas).where(eq(mesas.id, id));
  if (!actual) throw mesaNoEncontrada();
  throw new ErrorDeAplicacion(
    409,
    'MESA_EN_USO',
    actual.unionId === null
      ? `No puedes retirar ${actual.apodo}: está ${actual.estado === 'OCUPADA' ? 'ocupada' : 'reservada'}. Libérala primero.`
      : `No puedes retirar ${actual.apodo}: está unida a otras mesas. Sepáralas primero.`,
  );
}

/**
 * Reordena TODAS las mesas: la lista debe traer cada id exactamente una vez.
 * Pedir la lista completa (y no "sube esta una posición") evita que dos
 * dispositivos dejen el orden a medias: gana el último, completo.
 */
export function reordenarMesas(db: BaseDeDatos, entrada: OrdenMesas): Promise<MesaAdmin[]> {
  const { ids } = ordenMesasSchema.parse(entrada);

  return enTransaccion(db, async (tx) => {
    // FOR UPDATE: mientras se reordena, nadie crea ni cambia mesas
    const existentes = await tx.select({ id: mesas.id }).from(mesas).for('update');
    const idsExistentes = new Set(existentes.map((fila) => fila.id));
    if (ids.length !== idsExistentes.size || ids.some((id) => !idsExistentes.has(id))) {
      throw new ErrorDeAplicacion(
        422,
        'ORDEN_INCOMPLETO',
        'El nuevo orden debe incluir todas las mesas, cada una una sola vez.',
      );
    }

    for (const [posicion, id] of ids.entries()) {
      await tx.update(mesas).set({ ordenVisual: posicion }).where(eq(mesas.id, id));
    }

    return listarMesas(tx);
  });
}

export function registrarGestionarMesas(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  const soloAdmin = { preHandler: seguridad.exigirRol('ADMIN') };

  app.get('/api/v1/admin/mesas', soloAdmin, () => listarMesas(db));

  app.post('/api/v1/admin/mesas', soloAdmin, async (request, reply) => {
    const creada = await crearMesa(db, request.body as MesaEntrada);
    return reply.code(201).send(creada);
  });

  // Ruta fija: Fastify la prefiere sobre /:id, así "orden" nunca se toma por un id
  app.put('/api/v1/admin/mesas/orden', soloAdmin, (request) =>
    reordenarMesas(db, request.body as OrdenMesas),
  );

  app.put('/api/v1/admin/mesas/:id', soloAdmin, (request) => {
    const { id } = parametroIdSchema.parse(request.params);
    return editarMesa(db, id, request.body as MesaEntrada);
  });
}
