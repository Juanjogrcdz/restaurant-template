/**
 * Módulo MESAS — dueño de: uniones, mesas. (Las reservas llegan en la fase 3.)
 * Ver docs/ESPECIFICACION_APP.md §2.
 */
import { ESTADOS_MESA, type EstadoMesa, LIMITES_MESA } from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  serial,
  smallint,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { listaSql, marcaDeTiempo } from './_utilidades';

/**
 * Dos o más mesas juntadas que funcionan como una sola. Solo guarda su ESTADO:
 * el nombre ("M2-M4") y la capacidad (4 + 2) se calculan de sus mesas.
 */
export const uniones = pgTable(
  'uniones',
  {
    id: serial().primaryKey(),
    estado: varchar({ length: 20 }).$type<EstadoMesa>().notNull().default('LIBRE'),
    creadoEn: marcaDeTiempo(),
  },
  (t) => [check('uniones_estado_valido', sql`${t.estado} in ${listaSql(ESTADOS_MESA)}`)],
);

export const mesas = pgTable(
  'mesas',
  {
    id: serial().primaryKey(),
    apodo: varchar({ length: LIMITES_MESA.maxApodo }).notNull(),
    capacidad: smallint().notNull(),
    estado: varchar({ length: 20 }).$type<EstadoMesa>().notNull().default('LIBRE'),
    // FK INTERNA del módulo. RESTRICT: para borrar una unión hay que soltar
    // antes sus mesas (separar lo hace en la misma transacción).
    unionId: integer().references(() => uniones.id, { onDelete: 'restrict' }),
    ordenVisual: integer().notNull().default(0),
    // Una mesa retirada no se borra: se desactiva (como los usuarios, ADR-19)
    activa: boolean().notNull().default(true),
    creadoEn: marcaDeTiempo(),
  },
  (t) => [
    // "M2" y "m2" serían la misma mesa para cualquier persona
    uniqueIndex('mesas_apodo_unico').on(sql`lower(${t.apodo})`),
    check('mesas_apodo_no_vacio', sql`length(trim(${t.apodo})) > 0`),
    check(
      'mesas_capacidad_valida',
      sql`${t.capacidad} between ${sql.raw(String(LIMITES_MESA.minCapacidad))} and ${sql.raw(String(LIMITES_MESA.maxCapacidad))}`,
    ),
    check('mesas_estado_valido', sql`${t.estado} in ${listaSql(ESTADOS_MESA)}`),
    // ADR-28: mientras está unida, el estado es el de la UNIÓN. La mesa guarda
    // LIBRE como valor neutro, así al separarla ya queda libre y nunca hay dos
    // estados que se contradigan.
    check('mesas_unida_sin_estado_propio', sql`${t.unionId} is null or ${t.estado} = 'LIBRE'`),
    // Una mesa retirada no puede seguir unida
    check('mesas_inactiva_suelta', sql`${t.activa} or ${t.unionId} is null`),
    index('mesas_union_idx').on(t.unionId),
  ],
);
