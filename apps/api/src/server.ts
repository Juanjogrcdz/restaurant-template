import { construirApp } from './app';
import { env } from './shared/config/env';
import { cerrarConexion, db } from './shared/db/cliente';

const app = await construirApp({ db });

/**
 * Apagado ordenado ("graceful shutdown"): al recibir la señal de detenerse
 * (Ctrl+C, `docker stop`, un redeploy), el servidor deja de aceptar peticiones
 * nuevas, termina las que están en curso y cierra la base de datos. Como un
 * restaurante que a la hora de cierre no recibe más clientes, pero termina de
 * atender a los que ya están sentados.
 */
async function apagar(senal: string): Promise<void> {
  app.log.info(`Señal ${senal} recibida: cerrando servidor...`);
  try {
    await app.close();
    await cerrarConexion();
    process.exit(0);
  } catch (error) {
    app.log.error({ err: error }, 'Error durante el apagado');
    process.exit(1);
  }
}

process.once('SIGINT', () => void apagar('SIGINT'));
process.once('SIGTERM', () => void apagar('SIGTERM'));

try {
  await app.listen({ host: env.API_HOST, port: env.API_PORT });
} catch (error) {
  app.log.fatal({ err: error }, 'No se pudo iniciar el servidor');
  await cerrarConexion();
  process.exit(1);
}
