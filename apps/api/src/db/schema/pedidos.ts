/**
 * Módulo PEDIDOS — dueño de: pedidos, detalle_pedidos.
 */
import {
  ESTADOS_PEDIDO,
  type EstadoPedido,
  TIPOS_ENTREGA,
  type TipoEntrega,
} from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgTable, text, uuid, varchar } from 'drizzle-orm/pg-core';
import { listaSql, marcaDeTiempo } from './_utilidades';

export const pedidos = pgTable(
  'pedidos',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Identificador público: PED- + 5 caracteres sin ambigüedades (sin I, L, O, 0, 1). Ver ADR-02.
    codigoCorto: varchar({ length: 15 }).notNull().unique('pedidos_codigo_corto_unico'),
    // Gancho para V2 (cuentas de clientes): SIEMPRE NULL en V1 y sin FK todavía.
    clienteId: uuid(),
    nombreClienteTemporal: varchar({ length: 100 }).notNull(),
    telefonoContacto: varchar({ length: 25 }).notNull(),
    tipoEntrega: varchar({ length: 20 }).$type<TipoEntrega>().notNull(),
    direccionEntrega: text(),
    notasGenerales: text(),
    totalCalculado: numeric({ precision: 10, scale: 2 }).notNull(),
    estado: varchar({ length: 20 }).$type<EstadoPedido>().notNull().default('PENDIENTE_PAGO'),
    creadoEn: marcaDeTiempo(),
    actualizadoEn: marcaDeTiempo().$onUpdate(() => new Date()),
  },
  (t) => [
    check('pedidos_codigo_formato', sql`${t.codigoCorto} ~ '^PED-[A-HJKMNP-Z2-9]{5}$'`),
    check('pedidos_tipo_entrega_valido', sql`${t.tipoEntrega} in ${listaSql(TIPOS_ENTREGA)}`),
    check('pedidos_estado_valido', sql`${t.estado} in ${listaSql(ESTADOS_PEDIDO)}`),
    check('pedidos_total_positivo', sql`${t.totalCalculado} > 0`),
    // Defensa en profundidad: aunque Zod ya lo valida, la base de datos tampoco
    // acepta un domicilio sin dirección.
    // OJO: un CHECK que evalúa a NULL se considera APROBADO. Sin el coalesce,
    // length(trim(NULL)) da NULL y un domicilio sin dirección pasaría.
    check(
      'pedidos_domicilio_requiere_direccion',
      sql`${t.tipoEntrega} <> 'DOMICILIO' or coalesce(length(trim(${t.direccionEntrega})), 0) > 0`,
    ),
    // Panel operativo: "pedidos EN_PROCESO, del más reciente al más antiguo"
    index('pedidos_estado_creado_idx').on(t.estado, t.creadoEn.desc()),
    // Lista del personal sin filtro de estado ("Todos", "Entregados") y cada
    // "Cargar más": el MISMO orden que el cursor (creado_en, id). Sin él,
    // PostgreSQL lee la tabla entera y ordena (medido: 100k pedidos → 13 ms
    // y creciendo; con él, 0,1 ms en cualquier página). ADR-21.
    // OJO: ASCENDENTE a propósito. PostgreSQL lo recorre al revés y eso da
    // "DESC NULLS FIRST", lo que pide ORDER BY ... DESC. Uno declarado .desc()
    // sale "DESC NULLS LAST" y el planificador lo IGNORA (medido).
    index('pedidos_creado_id_idx').on(t.creadoEn, t.id),
  ],
);

export const detallePedidos = pgTable(
  'detalle_pedidos',
  {
    id: uuid().primaryKey().defaultRandom(),
    // FK INTERNA del módulo: si se borra el pedido, se borran sus líneas.
    pedidoId: uuid()
      .notNull()
      .references(() => pedidos.id, { onDelete: 'cascade' }),
    // Referencia LÓGICA a catalogo.platos, deliberadamente SIN FK (ADR-03):
    // los módulos no se amarran entre sí a nivel de base de datos.
    platoId: uuid().notNull(),
    // Congelamiento histórico: copia del plato en el momento de la compra
    nombrePlatoHistorico: varchar({ length: 120 }).notNull(),
    precioUnitarioHistorico: numeric({ precision: 10, scale: 2 }).notNull(),
    cantidad: integer().notNull(),
    notasPlato: varchar({ length: 255 }),
  },
  (t) => [
    check('detalle_cantidad_positiva', sql`${t.cantidad} > 0`),
    check('detalle_precio_positivo', sql`${t.precioUnitarioHistorico} > 0`),
    index('detalle_pedidos_pedido_idx').on(t.pedidoId),
  ],
);
