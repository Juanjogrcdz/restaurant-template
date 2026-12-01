/**
 * Módulo CATÁLOGO — dueño de: categorias, platos, etiquetas, plato_etiquetas.
 * Otros módulos acceden a estos datos SOLO a través de catalogo/contracts.
 */
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { marcaDeTiempo } from './_utilidades';

export const categorias = pgTable('categorias', {
  id: serial().primaryKey(),
  nombre: varchar({ length: 80 }).notNull(),
  ordenVisual: integer().notNull().default(0),
  activa: boolean().notNull().default(true),
});

export const platos = pgTable(
  'platos',
  {
    id: uuid().primaryKey().defaultRandom(),
    // FK INTERNA del módulo (categorias y platos tienen el mismo dueño): permitida.
    // RESTRICT: no se puede borrar una categoría que todavía tiene platos.
    categoriaId: integer()
      .notNull()
      .references(() => categorias.id, { onDelete: 'restrict' }),
    nombre: varchar({ length: 120 }).notNull(),
    descripcion: text(),
    // NUMERIC (decimal exacto), nunca REAL/FLOAT para dinero. Ver ADR-04.
    precioActual: numeric({ precision: 10, scale: 2 }).notNull(),
    imagenUrl: text(),
    disponible: boolean().notNull().default(true),
    creadoEn: marcaDeTiempo(),
  },
  (t) => [
    check('platos_precio_positivo', sql`${t.precioActual} > 0`),
    // PostgreSQL NO crea índices automáticamente para las FK. Sin este índice,
    // "dame los platos de la categoría X" recorrería toda la tabla.
    index('platos_categoria_idx').on(t.categoriaId),
  ],
);

export const etiquetas = pgTable(
  'etiquetas',
  {
    id: serial().primaryKey(),
    nombre: varchar({ length: 50 }).notNull(),
    // Identificador para URLs y filtros: ?etiqueta=sin-gluten
    slug: varchar({ length: 50 }).notNull().unique('etiquetas_slug_unico'),
  },
  (t) => [check('etiquetas_slug_valido', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`)],
);

/** Relación N:M entre platos y etiquetas (gancho para recomendaciones en V2). */
export const platoEtiquetas = pgTable(
  'plato_etiquetas',
  {
    platoId: uuid()
      .notNull()
      .references(() => platos.id, { onDelete: 'cascade' }),
    etiquetaId: integer()
      .notNull()
      .references(() => etiquetas.id, { onDelete: 'cascade' }),
  },
  (t) => [
    // La PK compuesta (plato_id, etiqueta_id) impide repetir una etiqueta en un
    // plato y además sirve de índice para buscar "etiquetas del plato X".
    primaryKey({ columns: [t.platoId, t.etiquetaId] }),
    // Índice para la búsqueda inversa: "platos con la etiqueta Y" (filtro del menú)
    index('plato_etiquetas_etiqueta_idx').on(t.etiquetaId),
  ],
);
