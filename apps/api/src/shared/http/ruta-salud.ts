import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { BaseDeDatos } from '../db/cliente';

/**
 * GET /api/v1/salud — "health check".
 *
 * Lo consultan Docker, la plataforma de despliegue y el monitoreo para saber si
 * la API está viva y si alcanza la base de datos. No es un caso de uso de
 * negocio, por eso vive en `shared/` y no en un módulo.
 */
export function registrarRutaSalud(app: FastifyInstance, db: BaseDeDatos): void {
  app.get('/api/v1/salud', async (_request, reply) => {
    const tiempoActivoSeg = Math.round(process.uptime());

    try {
      await db.execute(sql`select 1`);
      return { estado: 'ok', baseDeDatos: 'ok', tiempoActivoSeg };
    } catch (error) {
      app.log.error({ err: error }, 'La verificación de salud no alcanzó la base de datos');
      return reply.code(503).send({ estado: 'degradado', baseDeDatos: 'error', tiempoActivoSeg });
    }
  });
}
