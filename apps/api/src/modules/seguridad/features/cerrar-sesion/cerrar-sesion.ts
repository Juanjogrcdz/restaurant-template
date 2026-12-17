/**
 * POST /api/v1/auth/logout — borra la cookie de sesión.
 *
 * Cierra SOLO este dispositivo: en el computador compartido del restaurante,
 * que un empleado salga no debe sacar a los demás ni a sus otros equipos.
 * No exige sesión: cerrar una sesión que ya venció también debe "funcionar".
 *
 * Si se sospecha que alguien copió el pase, está POST /auth/logout/todos
 * (cerrar-sesion-en-todos), que invalida todas las copias de una vez.
 */
import type { FastifyInstance } from 'fastify';
import { NOMBRE_COOKIE_SESION, opcionesDeCookie } from '../../sesion';

export function registrarCerrarSesion(app: FastifyInstance): void {
  app.post('/api/v1/auth/logout', async (_request, reply) => {
    return reply.clearCookie(NOMBRE_COOKIE_SESION, opcionesDeCookie()).code(204).send();
  });
}
