import { z } from 'zod';
import { ROLES_ADMIN } from '../types/enums';

/**
 * CONTRATO HTTP de POST /api/v1/auth/login (cuerpo).
 * El email se normaliza ("  Admin@Demo.com " → "admin@demo.com"): en la base de
 * datos es único sin distinguir mayúsculas. La contraseña NO se recorta: un
 * espacio al final puede ser parte de ella.
 */
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Escribe un email válido').max(150));

export const inicioSesionSchema = z.object({
  email: emailSchema,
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

// ─── Slice #12: gestionar-usuarios (solo ADMIN) ───────────────────────────────

/** Contraseñas NUEVAS (las del login solo exigen no estar vacías: valen las ya creadas). */
export const LARGO_MINIMO_CONTRASENA = 12;

/**
 * Política de contraseñas (NIST SP 800-63B y OWASP ASVS): lo que protege es la
 * LONGITUD, no las reglas de "una mayúscula y un símbolo" (que producen
 * "Clave123!", fácil de adivinar). Se aceptan espacios: una frase como
 * "pollo asado con papas" es larga y fácil de recordar.
 */
export const contrasenaNuevaSchema = z
  .string()
  .min(LARGO_MINIMO_CONTRASENA, `Usa al menos ${LARGO_MINIMO_CONTRASENA} caracteres`)
  .max(200, 'Usa como máximo 200 caracteres')
  .refine((c) => c.trim().length >= LARGO_MINIMO_CONTRASENA, {
    error: 'No cuentes los espacios al inicio o al final',
  });

/** POST /api/v1/admin/usuarios */
export const usuarioNuevoSchema = z.object({
  email: emailSchema,
  rol: z.enum(ROLES_ADMIN, 'Elige un rol'),
  contrasena: contrasenaNuevaSchema,
});

/** PATCH /api/v1/admin/usuarios/:id — solo lo que se quiere cambiar. */
export const cambioUsuarioSchema = z
  .object({
    rol: z.enum(ROLES_ADMIN, 'Elige un rol').optional(),
    activo: z.boolean().optional(),
  })
  .strict()
  .refine((c) => c.rol !== undefined || c.activo !== undefined, {
    error: 'Indica el rol o el estado (activo) a cambiar',
  });

/** PUT /api/v1/admin/usuarios/:id/contrasena */
export const restablecerContrasenaSchema = z.object({ contrasena: contrasenaNuevaSchema });

/**
 * PUT /api/v1/auth/contrasena — cada persona cambia SU contraseña.
 * Pide la actual (como el login: basta con que no esté vacía) para que quien
 * encuentre el panel abierto en un computador compartido no pueda adueñarse de
 * la cuenta. La nueva sigue la política de siempre y debe ser distinta.
 */
export const cambioContrasenaPropiaSchema = z
  .object({
    actual: z.string().min(1, 'Escribe tu contraseña actual').max(200),
    nueva: contrasenaNuevaSchema,
  })
  .strict()
  .refine((c) => c.nueva !== c.actual, {
    error: 'La nueva contraseña debe ser distinta de la actual',
    path: ['nueva'],
  });

/** Un usuario del panel tal como lo ve el ADMIN. Nunca incluye el hash. */
export const usuarioPanelSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  rol: z.enum(ROLES_ADMIN),
  activo: z.boolean(),
  creadoEn: z.iso.datetime({ offset: true }),
});

export type InicioSesionEntrada = z.input<typeof inicioSesionSchema>;
export type InicioSesion = z.output<typeof inicioSesionSchema>;
export type Sesion = z.infer<typeof sesionSchema>;
export type UsuarioNuevoEntrada = z.input<typeof usuarioNuevoSchema>;
export type CambioUsuario = z.infer<typeof cambioUsuarioSchema>;
export type RestablecerContrasenaEntrada = z.input<typeof restablecerContrasenaSchema>;
export type UsuarioPanel = z.infer<typeof usuarioPanelSchema>;
export type CambioContrasenaPropia = z.input<typeof cambioContrasenaPropiaSchema>;
