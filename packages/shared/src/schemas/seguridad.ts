import { z } from 'zod';
import { ROLES_ADMIN } from '../types/enums';

/**
 * CONTRATO HTTP de POST /api/v1/auth/login (cuerpo).
 * El email se normaliza ("  Admin@Demo.com " → "admin@demo.com"): en la base de
 * datos es único sin distinguir mayúsculas. La contraseña NO se recorta: un
 * espacio al final puede ser parte de ella.
 */
export const inicioSesionSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Escribe un email válido').max(150)),
  // Tope de longitud: nadie usa contraseñas de 1 MB, y así un atacante no
  // puede mandar textos gigantes para hacer trabajar de más al servidor
  contrasena: z.string().min(1, 'Escribe tu contraseña').max(200),
});

/** CONTRATO HTTP de la respuesta del login y de GET /api/v1/auth/sesion. */
export const sesionSchema = z.object({
  email: z.string(),
  rol: z.enum(ROLES_ADMIN),
  /** Cuándo vence la sesión (12 a. m. o 12 p. m. en la hora del restaurante). */
  venceEn: z.iso.datetime({ offset: true }),
});

export type InicioSesionEntrada = z.input<typeof inicioSesionSchema>;
export type InicioSesion = z.output<typeof inicioSesionSchema>;
export type Sesion = z.infer<typeof sesionSchema>;
