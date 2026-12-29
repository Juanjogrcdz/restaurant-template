import { z } from 'zod';
import { ESTADOS_MESA, TIPOS_UNIDAD } from '../types/enums';

/**
 * CONTRATOS HTTP del módulo mesas (docs/ESPECIFICACION_APP.md §3).
 *
 * Una mesa tiene un APODO que pone el restaurante ("M2", "Terraza 1") y una
 * CAPACIDAD. Varias mesas juntas forman una UNIÓN, que funciona como una sola
 * y tiene el estado de todas. Una mesa suelta o una unión es una "unidad de
 * servicio": lo que se ve en el tablero del salón.
 */

/** Mayor valor de un INTEGER de PostgreSQL (columna SERIAL). */
const MAXIMO_INTEGER = 2_147_483_647;
const idSerialSchema = z.number().int().positive().max(MAXIMO_INTEGER);

/** Sin caracteres de control (tabuladores, saltos de línea…), como los nombres del catálogo. */
const sinCaracteresDeControl = /^[^\p{Cc}\p{Cf}]*$/u;

export const LIMITES_MESA = {
  maxApodo: 30,
  minCapacidad: 1,
  maxCapacidad: 30,
  /** Más mesas que esto en una sola unión no tiene sentido en un salón real. */
  maxMesasPorUnion: 20,
} as const;

// ─── Gestionar mesas (#14, solo ADMIN) ──────────────────────────────────────

/** Cuerpo de POST /admin/mesas y PUT /admin/mesas/:id */
export const mesaEntradaSchema = z
  .object({
    apodo: z
      .string()
      .trim()
      .min(1, 'Escribe un apodo para la mesa')
      .max(LIMITES_MESA.maxApodo, `Máximo ${LIMITES_MESA.maxApodo} caracteres`)
      .regex(sinCaracteresDeControl, 'El apodo tiene caracteres no permitidos'),
    capacidad: z
      .number('Escribe cuántas personas caben')
      .int('La capacidad es un número entero')
      .min(LIMITES_MESA.minCapacidad, 'Al menos 1 persona')
      .max(LIMITES_MESA.maxCapacidad, `Máximo ${LIMITES_MESA.maxCapacidad} personas`),
    /** false = retirada: no aparece en el salón ni se puede usar. No se borra. */
    activa: z.boolean().default(true),
  })
  .strict();

/** Cuerpo de PUT /admin/mesas/orden: TODOS los ids, en el orden del salón. */
export const ordenMesasSchema = z
  .object({
    ids: z
      .array(idSerialSchema)
      .min(1)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, 'Hay mesas repetidas'),
  })
  .strict();

/** Una mesa como la ve el ADMIN al gestionarlas. */
export const mesaAdminSchema = z.object({
  id: z.number().int(),
  apodo: z.string(),
  capacidad: z.number().int(),
  ordenVisual: z.number().int(),
  activa: z.boolean(),
  /** Estado de la mesa SUELTA. Si está unida, manda el de su unión. */
  estado: z.enum(ESTADOS_MESA),
  unionId: z.number().int().nullable(),
});

// ─── Ver el salón (#15) ─────────────────────────────────────────────────────

export const mesaDeUnidadSchema = z.object({
  id: z.number().int(),
  apodo: z.string(),
  capacidad: z.number().int(),
});

/**
 * Una unidad de servicio: una mesa suelta (`MESA`, con el id de la mesa) o una
 * unión (`UNION`, con el id de la unión). El nombre y la capacidad de una unión
 * se CALCULAN de sus mesas ("M2-M4", 4 + 2 = 6): no se guardan, así nunca se
 * desincronizan.
 */
export const unidadDeServicioSchema = z.object({
  tipo: z.enum(TIPOS_UNIDAD),
  id: z.number().int(),
  nombre: z.string(),
  capacidad: z.number().int(),
  estado: z.enum(ESTADOS_MESA),
  mesas: z.array(mesaDeUnidadSchema).min(1),
});

/** Respuesta de GET /admin/salon: la "foto" del salón, en el orden del salón. */
export const salonSchema = z.object({
  unidades: z.array(unidadDeServicioSchema),
});

// ─── Cambiar estado (#16) ───────────────────────────────────────────────────

/**
 * Cuerpo de PATCH /admin/mesas/:id/estado y /admin/uniones/:id/estado.
 * `desde` es el estado que la persona VEÍA: si otro dispositivo lo cambió
 * mientras tanto, la API responde 409 MESA_DESACTUALIZADA (ADR-20).
 */
export const cambioEstadoMesaSchema = z
  .object({
    desde: z.enum(ESTADOS_MESA, 'Estado de origen inválido'),
    estado: z.enum(ESTADOS_MESA, 'Estado de destino inválido'),
  })
  .strict()
  .refine((c) => c.desde !== c.estado, {
    error: 'El estado nuevo debe ser distinto del actual',
    path: ['estado'],
  });

// ─── Unir (#17) ─────────────────────────────────────────────────────────────

/** Cuerpo de POST /admin/uniones */
export const unionEntradaSchema = z
  .object({
    mesaIds: z
      .array(idSerialSchema)
      .min(2, 'Una unión necesita al menos 2 mesas')
      .max(LIMITES_MESA.maxMesasPorUnion, `Máximo ${LIMITES_MESA.maxMesasPorUnion} mesas`)
      .refine((ids) => new Set(ids).size === ids.length, 'Hay mesas repetidas'),
  })
  .strict();

export type MesaEntrada = z.input<typeof mesaEntradaSchema>;
export type OrdenMesas = z.infer<typeof ordenMesasSchema>;
export type MesaAdmin = z.infer<typeof mesaAdminSchema>;
export type MesaDeUnidad = z.infer<typeof mesaDeUnidadSchema>;
export type UnidadDeServicio = z.infer<typeof unidadDeServicioSchema>;
export type Salon = z.infer<typeof salonSchema>;
export type CambioEstadoMesa = z.infer<typeof cambioEstadoMesaSchema>;
export type UnionEntrada = z.infer<typeof unionEntradaSchema>;
