import { z } from 'zod';

/**
 * Validación de variables de entorno al arrancar ("fail fast").
 *
 * Si falta una variable o tiene un formato inválido, la API se niega a arrancar
 * con un mensaje claro, en lugar de fallar minutos después con un error confuso
 * en la primera consulta a la base de datos.
 */
export const esquemaEnv = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_HOST: z.string().default('0.0.0.0'),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    LOG_LEVEL: z
      .enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace'])
      .default('info'),
    DATABASE_URL: z
      .string()
      .url()
      .refine((url) => url.startsWith('postgres://') || url.startsWith('postgresql://'), {
        message: 'Debe ser una URL de PostgreSQL (postgres://...)',
      }),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((valor) =>
        valor
          .split(',')
          .map((origen) => origen.trim())
          .filter(Boolean),
      ),

    // --- Límite de solicitudes por IP (ESPECIFICACION §5.1), por minuto ---
    LIMITE_GENERAL_POR_MINUTO: z.coerce.number().int().positive().default(100),
    LIMITE_CREAR_PEDIDO_POR_MINUTO: z.coerce.number().int().positive().default(5),
    LIMITE_CONSULTAR_PEDIDO_POR_MINUTO: z.coerce.number().int().positive().default(30),
    // true SOLO detrás de un proxy de confianza (Render, Koyeb, Fly...): la IP real
    // del visitante llega en X-Forwarded-For. Sin proxy, cualquiera podría inventar
    // ese encabezado y saltarse el límite cambiando de "IP" en cada petición.
    TRUST_PROXY: z.stringbool().default(false),

    // --- Sesiones del panel (Fase 3) ---
    // Clave con la que la API FIRMA los pases de sesión: quien la conozca puede
    // fabricar pases de ADMIN. Larga, aleatoria, distinta en cada despliegue y
    // NUNCA en el repositorio. Generar con: openssl rand -base64 48
    SESION_SECRETO: z
      .string()
      .min(32, 'Debe tener al menos 32 caracteres (genera uno con: openssl rand -base64 48)'),
    // Intentos de inicio de sesión por IP cada 15 minutos (§5.1): frena a quien
    // prueba contraseñas una tras otra ("fuerza bruta")
    LIMITE_INICIO_SESION_POR_15_MINUTOS: z.coerce.number().int().positive().default(5),
  })
  // El valor de ejemplo de .env.example es PÚBLICO (está en el repositorio):
  // con él cualquiera podría fabricar pases de ADMIN. En producción, prohibido.
  .refine(
    (variables) =>
      variables.NODE_ENV !== 'production' || !variables.SESION_SECRETO.startsWith('cambia-esto'),
    {
      path: ['SESION_SECRETO'],
      message: 'Es el valor de ejemplo: genera uno propio con openssl rand -base64 48',
    },
  );

export type Env = z.infer<typeof esquemaEnv>;

function cargarEnv(): Env {
  const resultado = esquemaEnv.safeParse(process.env);

  if (!resultado.success) {
    console.error('❌ Variables de entorno inválidas:');
    console.error(z.prettifyError(resultado.error));
    process.exit(1);
  }

  return resultado.data;
}

export const env = cargarEnv();
