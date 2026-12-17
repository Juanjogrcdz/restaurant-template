import { z } from 'zod';
import { etiquetaSchema, slugSchema } from './catalogo';

/**
 * CONTRATOS HTTP del catálogo en el PANEL (/api/v1/admin/...).
 *
 * Los textos que escribe el administrador se recortan y no admiten caracteres
 * de control (tabuladores, saltos de línea, etc.) en los nombres: un nombre
 * aparece en el menú, en el carrito y en el mensaje de WhatsApp, y ahí un
 * salto de línea "invisible" rompería el formato.
 */
const sinCaracteresDeControl = /^[^\p{Cc}\p{Cf}]*$/u;

function nombreSchema(maximo: number) {
  return z
    .string()
    .trim()
    .min(1, 'Escribe un nombre')
    .max(maximo, `Máximo ${maximo} caracteres`)
    .regex(sinCaracteresDeControl, 'El nombre tiene caracteres no permitidos');
}

/**
 * Precio que escribe el administrador: texto decimal exacto, mayor que cero y
 * que quepa en la columna NUMERIC(10,2) (hasta 99 999 999.99). Ver ADR-04.
 */
export const precioEntradaSchema = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Formato esperado: 12345.67 (hasta 8 cifras enteras)')
  .refine((precio) => Number(precio) > 0, 'El precio debe ser mayor que cero');

/**
 * Solo enlaces https: un "javascript:..." o "data:..." en un <img src> o en un
 * enlace sería una puerta para ejecutar código en el navegador del cliente.
 */
export const imagenUrlSchema = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'Usa un enlace https válido' })
  .max(2000);

/** Texto opcional: ausente, "" o solo espacios equivalen a "sin valor" (null). */
function opcional<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (valor) =>
      valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
    schema.nullable(),
  );
}

// ─── Categorías (#4) ────────────────────────────────────────────────────────

/** Cuerpo de POST /admin/categorias y PUT /admin/categorias/:id */
export const categoriaEntradaSchema = z.object({
  nombre: nombreSchema(80),
  /** false = oculta: ni ella ni sus platos se ven ni se pueden pedir. */
  activa: z.boolean().default(true),
});

/** Cuerpo de PUT /admin/categorias/orden: TODOS los ids, en el orden deseado. */
export const ordenCategoriasSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, 'Hay categorías repetidas'),
});

export const categoriaAdminSchema = z.object({
  id: z.number().int(),
  nombre: z.string(),
  ordenVisual: z.number().int(),
  activa: z.boolean(),
});

// ─── Platos (#5 y #6) ───────────────────────────────────────────────────────

/**
 * Cuerpo de POST /admin/platos y PUT /admin/platos/:id (reemplazo completo).
 * La disponibilidad NO va aquí: tiene su propia ruta (#6), que también puede
 * usar el OPERADOR. Un plato nuevo nace disponible.
 */
export const platoEntradaSchema = z.object({
  categoriaId: z.number().int().positive(),
  nombre: nombreSchema(120),
  descripcion: opcional(z.string().trim().max(500, 'Máximo 500 caracteres')),
  precio: precioEntradaSchema,
  imagenUrl: opcional(imagenUrlSchema),
  /** Slugs de etiquetas EXISTENTES (en V1 solo se crean con el seed). */
  etiquetas: z
    .array(slugSchema)
    .max(20)
    .default([])
    .transform((slugs) => [...new Set(slugs)]),
});

/** Cuerpo de PATCH /admin/platos/:id/disponibilidad */
export const disponibilidadEntradaSchema = z.object({
  disponible: z.boolean(),
});

export const platoAdminSchema = z.object({
  id: z.uuid(),
  categoriaId: z.number().int(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
  precio: z.string(),
  imagenUrl: z.string().nullable(),
  disponible: z.boolean(),
  /** Slugs de sus etiquetas, en orden alfabético. */
  etiquetas: z.array(slugSchema),
});

export const disponibilidadPlatoSchema = z.object({
  id: z.uuid(),
  disponible: z.boolean(),
});

// ─── Lectura completa para el panel ─────────────────────────────────────────

/**
 * CONTRATO HTTP de GET /api/v1/admin/catalogo. A diferencia del menú público,
 * incluye categorías ocultas y categorías vacías: el panel debe poder verlas
 * para volver a activarlas o llenarlas.
 */
export const catalogoAdminSchema = z.object({
  categorias: z.array(categoriaAdminSchema.extend({ platos: z.array(platoAdminSchema) })),
  /** Todas las etiquetas existentes (para los casilleros del formulario). */
  etiquetas: z.array(etiquetaSchema),
});

export type CategoriaEntrada = z.input<typeof categoriaEntradaSchema>;
export type OrdenCategorias = z.infer<typeof ordenCategoriasSchema>;
export type CategoriaAdmin = z.infer<typeof categoriaAdminSchema>;
export type PlatoEntrada = z.input<typeof platoEntradaSchema>;
export type PlatoValidado = z.output<typeof platoEntradaSchema>;
export type DisponibilidadEntrada = z.infer<typeof disponibilidadEntradaSchema>;
export type PlatoAdmin = z.infer<typeof platoAdminSchema>;
export type DisponibilidadPlato = z.infer<typeof disponibilidadPlatoSchema>;
export type CatalogoAdmin = z.infer<typeof catalogoAdminSchema>;
