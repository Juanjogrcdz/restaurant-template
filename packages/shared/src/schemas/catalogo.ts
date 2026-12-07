import { z } from 'zod';

/** Identificador de etiqueta para URLs: minúsculas, números y guiones (ej. "sin-gluten"). */
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Formato esperado: minúsculas y guiones (ej. sin-gluten)')
  .max(50);

/**
 * Dinero como TEXTO decimal exacto ("9000.00"), nunca como número de JavaScript:
 * los number de JS son de punto flotante (0.1 + 0.2 = 0.30000000000000004).
 * Ver ADR-04.
 */
export const dineroSchema = z.string().regex(/^\d+(\.\d{1,2})?$/, 'Formato esperado: 12345.67');

export const etiquetaSchema = z.object({
  nombre: z.string(),
  slug: slugSchema,
});

export const platoPublicoSchema = z.object({
  id: z.uuid(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  precio: dineroSchema,
  imagenUrl: z.url().nullable(),
  /** false = "Agotado": se muestra en el menú, pero no se puede pedir. */
  disponible: z.boolean(),
  etiquetas: z.array(etiquetaSchema),
});

export const categoriaMenuSchema = z.object({
  id: z.number().int(),
  nombre: z.string(),
  platos: z.array(platoPublicoSchema),
});

/** CONTRATO HTTP de GET /api/v1/catalogo */
export const menuPublicoSchema = z.object({
  /** Categorías activas, en orden visual, que tienen al menos un plato. */
  categorias: z.array(categoriaMenuSchema),
  /** Todas las etiquetas existentes (para pintar los filtros). */
  etiquetas: z.array(etiquetaSchema),
});

/** Parámetros de consulta (?etiqueta=vegetariano) */
export const filtroMenuSchema = z.object({
  etiqueta: slugSchema.optional(),
});

export type Etiqueta = z.infer<typeof etiquetaSchema>;
export type PlatoPublico = z.infer<typeof platoPublicoSchema>;
export type CategoriaMenu = z.infer<typeof categoriaMenuSchema>;
export type MenuPublico = z.infer<typeof menuPublicoSchema>;
export type FiltroMenu = z.infer<typeof filtroMenuSchema>;
