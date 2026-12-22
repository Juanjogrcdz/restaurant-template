import { z } from 'zod';
import { urlBaseDeDatosSchema } from './url-base-de-datos';

/**
 * Validación de variables de entorno al arrancar ("fail fast").
 *
 * Si falta una variable o tiene un formato inválido, la API se niega a arrancar
 * con un mensaje claro, en lugar de fallar minutos después con un error confuso
 * en la primera consulta a la base de datos.
 */
/**
 * Render (y otras plataformas) le dicen a la app en qué puerto escuchar con la
 * variable PORT. Si no se fijó API_PORT, se usa PORT: así no hay que repetirla.
 */
function usarPuertoDeLaPlataforma(variables: unknown) {
  if (typeof variables !== 'object' || variables === null) return variables;
  const { API_PORT, PORT } = variables as Record<string, unknown>;
  return API_PORT === undefined && PORT !== undefined
    ? { ...variables, API_PORT: PORT }
    : variables;
}

export const esquemaEnv = z.preprocess(
  usarPuertoDeLaPlataforma,
  z
    .object({
      NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
      API_HOST: z.string().default('0.0.0.0'),
      API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
      LOG_LEVEL: z
        .enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace'])
        .default('info'),
      DATABASE_URL: urlBaseDeDatosSchema,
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
      // QUÉ direcciones son proxies NUESTROS (false = ninguno; la API recibe
      // directo a los visitantes). Cada proxy AGREGA al final de X-Forwarded-For
      // la IP de quien le habló. Fastify recorre la cadena desde la derecha
      // mientras las IP sean de nuestros proxies y se queda con la primera que no
      // lo es: la del visitante real. Lo de la izquierda lo pudo inventar cualquiera.
      //
      // Valores: false, o una lista separada por comas de IP, rangos CIDR o los
      // nombres loopback / linklocal / uniquelocal (redes privadas, como la de
      // Docker). Ejemplo detrás del nginx de docker-compose: uniquelocal.
      //
      // Se rechazan (auditoría Día 8):
      //   - "true": confía en TODA la cadena; inventando una IP distinta en cada
      //     intento se saltaban los límites de solicitudes (también el de login).
      //   - un número de saltos ("1"): Fastify 5 ya no lo admite y, por
      //     seguridad, con un número no confía en nada (todos compartirían un
      //     mismo contador detrás del proxy).
      TRUST_PROXY: z
        .string()
        .trim()
        .default('false')
        .refine((valor) => valor !== 'true', {
          message:
            'Indica QUÉ direcciones son tus proxies (ej. uniquelocal para la red de Docker). ' +
            '"true" confía en cualquier X-Forwarded-For y permite saltarse los límites.',
        })
        .refine((valor) => !/^\d+$/.test(valor), {
          message:
            'Fastify 5 no admite un número de saltos: indica las direcciones de tus proxies ' +
            '(ej. uniquelocal).',
        })
        .refine(
          (valor) =>
            valor === 'false' ||
            valor
              .split(',')
              .map((parte) => parte.trim())
              .every((parte) =>
                /^(loopback|linklocal|uniquelocal|[0-9a-fA-F.:]+(\/\d{1,3})?)$/.test(parte),
              ),
          {
            message:
              'Usa false o IP, rangos CIDR o loopback/linklocal/uniquelocal separados por comas',
          },
        )
        .transform((valor) => (valor === 'false' ? (false as const) : valor)),

      // --- IP del visitante en producción (ADR-23, ver ip-desde-proxy.ts) ---
      // Vercel agrega a cada petición reenviada el encabezado x-proxy-secreto
      // con este valor y la IP real del visitante en PROXY_ENCABEZADO_IP. La
      // API solo le cree esa IP si el secreto coincide: quien llame directo a
      // la API no lo conoce. Vacío = desactivado (local, Docker con nginx).
      PROXY_SECRETO: z
        .string()
        .trim()
        .default('')
        .refine((valor) => valor === '' || valor.length >= 32, {
          message: 'Debe tener al menos 32 caracteres (o quedar vacío para desactivarlo)',
        }),
      PROXY_ENCABEZADO_IP: z
        .string()
        .trim()
        .toLowerCase()
        .default('x-vercel-forwarded-for')
        .refine((valor) => /^[a-z0-9-]+$/.test(valor), {
          message: 'Nombre de encabezado inválido',
        }),
      // Para quien llama DIRECTO a la API: el encabezado donde la plataforma
      // anota la IP de quien conecta (Render, detrás de Cloudflare:
      // cf-connecting-ip). Vacío = no hay (local, Docker): solo si la
      // plataforma lo escribe siempre y el visitante no puede inventarlo.
      PLATAFORMA_ENCABEZADO_IP: z
        .string()
        .trim()
        .toLowerCase()
        .default('')
        .refine((valor) => /^[a-z0-9-]*$/.test(valor), {
          message: 'Nombre de encabezado inválido',
        }),

      // --- Sesiones del panel (Fase 3) ---
      // Clave con la que la API FIRMA los pases de sesión: quien la conozca puede
      // fabricar pases de ADMIN. Larga, aleatoria, distinta en cada despliegue y
      // NUNCA en el repositorio. Generar con: openssl rand -base64 48
      SESION_SECRETO: z
        .string()
        .min(
          32,
          'Debe tener al menos 32 caracteres (cómo generar uno: ver SESION_SECRETO en .env.example)',
        ),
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
    ),
);

export type Env = z.output<typeof esquemaEnv>;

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
