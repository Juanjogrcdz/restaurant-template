import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './shared/config/env';
import type { BaseDeDatos } from './shared/db/cliente';
import { registrarRutaSalud } from './shared/http/ruta-salud';

interface OpcionesApp {
  db: BaseDeDatos;
}

/**
 * Fábrica de la aplicación: construye Fastify con sus plugins y rutas, pero NO
 * la pone a escuchar en un puerto. Separarlo de server.ts permite que las
 * pruebas de integración creen la app y le hagan peticiones simuladas con
 * `app.inject()`, sin abrir puertos reales.
 *
 * La base de datos se recibe como parámetro (inyección de dependencias): las
 * pruebas pueden pasar una conexión a una base de datos de pruebas.
 */
export async function construirApp({ db }: OpcionesApp): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // En desarrollo, logs legibles y con colores; en producción, JSON puro
      // (más eficiente y fácil de procesar por las plataformas de logs).
      ...(env.NODE_ENV === 'development' && {
        transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss' } },
      }),
    },
  });

  await app.register(cors, { origin: env.CORS_ORIGINS });

  registrarRutaSalud(app, db);

  return app;
}
