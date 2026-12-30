/**
 * Módulo MESAS — dueño de: uniones, mesas, reservas, reserva_mesas.
 * Ver docs/ESPECIFICACION_APP.md §2.
 */
import {
  ESTADOS_MESA,
  ESTADOS_RESERVA,
  type EstadoMesa,
  type EstadoReserva,
  LIMITES_MESA,
  LIMITES_RESERVA,
} from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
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

/**
 * Un compromiso con un cliente para una fecha y hora. Guarda QUÉ MESAS se le
 * apartaron (reserva_mesas), no una unión: las uniones son temporales y una
 * reserva del sábado no puede depender de una unión que hoy no existe. Al
 * apartar o al llegar, si son varias, se unen (ESPECIFICACION_APP §2.2).
 */
export const reservas = pgTable(
  'reservas',
  {
    id: uuid().primaryKey().defaultRandom(),
    nombreCliente: varchar({ length: LIMITES_RESERVA.maxNombre }).notNull(),
    // Opcional a propósito (Ley 1581: solo los datos necesarios)
    telefonoContacto: varchar({ length: 25 }),
    fechaHora: timestamp({ withTimezone: true }).notNull(),
    personas: smallint().notNull(),
    notas: varchar({ length: LIMITES_RESERVA.maxNotas }),
    estado: varchar({ length: 20 }).$type<EstadoReserva>().notNull().default('PENDIENTE'),
    // Referencia LÓGICA a seguridad.usuarios_admin, sin FK (ADR-03)
    creadoPor: uuid().notNull(),
    creadoEn: marcaDeTiempo(),
    actualizadoEn: marcaDeTiempo().$onUpdate(() => new Date()),
  },
  (t) => [
    check('reservas_nombre_no_vacio', sql`length(trim(${t.nombreCliente})) > 0`),
    check(
      'reservas_personas_validas',
      sql`${t.personas} between 1 and ${sql.raw(String(LIMITES_RESERVA.maxPersonas))}`,
    ),
    check('reservas_estado_valido', sql`${t.estado} in ${listaSql(ESTADOS_RESERVA)}`),
    // La agenda de un día y el aviso de cruces buscan por fecha y hora
    index('reservas_fecha_hora_idx').on(t.fechaHora),
  ],
);

export const reservaMesas = pgTable(
  'reserva_mesas',
  {
    // FK internas del módulo: si se borra la reserva, se borran sus filas;
    // una mesa con reservas no se puede borrar (se retira, ADR-19)
    reservaId: uuid()
      .notNull()
      .references(() => reservas.id, { onDelete: 'cascade' }),
    mesaId: integer()
      .notNull()
      .references(() => mesas.id, { onDelete: 'restrict' }),
  },
  (t) => [
    primaryKey({ columns: [t.reservaId, t.mesaId] }),
    // "¿Qué reservas usan la M4?" (aviso de cruces)
    index('reserva_mesas_mesa_idx').on(t.mesaId),
  ],
);
