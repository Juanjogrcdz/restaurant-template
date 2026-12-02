import { z } from 'zod';

/** Hora de reloj en formato HH:mm de 24 horas (ej. "11:30", "02:00"). */
export const horaSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Formato esperado HH:mm');

/** Color hexadecimal de 6 dígitos (ej. "#EA580C"). */
export const colorHexSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Formato esperado #RRGGBB');

/**
 * Formato ÚNICO de error de toda la API. El frontend siempre puede leer
 * `error.codigo` (para decidir qué hacer) y `error.mensaje` (para mostrarlo).
 */
export const errorApiSchema = z.object({
  error: z.object({
    codigo: z.string(),
    mensaje: z.string(),
    detalles: z.unknown().optional(),
  }),
});

export type ErrorApi = z.infer<typeof errorApiSchema>;
