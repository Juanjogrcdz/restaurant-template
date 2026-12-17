/**
 * Cómo se escribe cada PETICIÓN en los logs: sin la parte de la URL después
 * del "?" (la query).
 *
 * ¿Por qué? La query lleva lo que la persona escribió: el panel busca pedidos
 * con ?q=Ana María. Los logs se guardan por meses, se copian a otras
 * plataformas y los leen más personas que el panel: no deben acumular nombres
 * de clientes. Se quita SIEMPRE (no solo en /pedidos): una ruta nueva con
 * datos personales en la query queda protegida sin acordarse de nada.
 */
import type { FastifyRequest } from 'fastify';

export function serializarSolicitud(request: FastifyRequest) {
  return {
    method: request.method,
    url: request.url.split('?')[0],
    host: request.host,
    remoteAddress: request.ip,
    remotePort: request.socket.remotePort,
  };
}
