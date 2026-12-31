import { z } from 'zod';

/** Hora de reloj en formato HH:mm de 24 horas (ej. "11:30", "02:00"). */
export const horaSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Formato esperado HH:mm');

/**
 * Teléfono de contacto escrito por una persona: dígitos con +, espacios,
 * guiones o paréntesis, y entre 7 y 15 dígitos (el máximo internacional, E.164).
 * Lo usan los pedidos y las reservas.
 */
export const telefonoSchema = (mensajeSiFalta = 'Escribe tu teléfono') =>
  z
    .string()
    .trim()
    .min(1, mensajeSiFalta)
    .max(25)
    .regex(/^\+?[\d\s()-]+$/, 'Solo números, espacios, +, - y paréntesis')
    .refine((telefono) => {
      const digitos = telefono.replace(/\D/g, '').length;
      return digitos >= 7 && digitos <= 15;
    }, 'El teléfono debe tener entre 7 y 15 dígitos');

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
