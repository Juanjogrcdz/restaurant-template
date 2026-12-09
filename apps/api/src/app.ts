import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { registrarModuloCatalogo } from './modules/catalogo';
import { crearCatalogoContract } from './modules/catalogo/contracts/catalogo-contract';
import { registrarModuloPedidos } from './modules/pedidos';
import { registrarModuloRestaurante } from './modules/restaurante';
import { crearRestauranteContract } from './modules/restaurante/contracts/restaurante-contract';
import { env } from './shared/config/env';
import type { Dependencias } from './shared/dependencias';
import { registrarManejoDeErrores } from './shared/http/errores';
import { registrarRutaSalud } from './shared/http/ruta-salud';

interface OpcionesApp {
  db: Dependencias['db'];
  /** Opcional: por defecto, el reloj real. Las pruebas pueden "detener el tiempo". */
  reloj?: Dependencias['reloj'];
}

/**
 * Fábrica de la aplicación: construye Fastify con sus plugins y rutas, pero NO
 * la pone a escuchar en un puerto. Separarlo de server.ts permite que las
 * pruebas de integración creen la app y le hagan peticiones simuladas con
 * `app.inject()`, sin abrir puertos reales.
 *
 * Las dependencias (base de datos y reloj) se reciben como parámetro: las
 * pruebas pueden pasar una base de datos de pruebas o un reloj fijo.
 */
export async function construirApp({
  db,
  reloj = () => new Date(),
}: OpcionesApp): Promise<FastifyInstance> {
  const dependencias: Dependencias = { db, reloj };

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
  registrarManejoDeErrores(app);

  // Infraestructura
  registrarRutaSalud(app, db);

  // Módulos de negocio
  registrarModuloRestaurante(app, dependencias);
  registrarModuloCatalogo(app, dependencias);
  // Pedidos depende de los otros dos módulos SOLO a través de sus contratos.
  // app.ts es el único lugar que conoce a todos y los conecta.
  registrarModuloPedidos(app, dependencias, {
    restaurante: crearRestauranteContract(dependencias),
    catalogo: crearCatalogoContract(dependencias),
  });

  return app;
}
