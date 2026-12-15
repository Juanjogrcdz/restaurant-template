/**
 * POST /api/v1/auth/logout — borra la cookie de sesión.
 *
 * No exige sesión: cerrar una sesión que ya venció también debe "funcionar".
 * Límite conocido: el pase es autocontenido (no se guarda en la base de
 * datos), así que una COPIA robada seguiría sirviendo hasta su vencimiento.
 * Por eso la cookie es HttpOnly (difícil de copiar) y los pases duran poco.
 */
import type { FastifyInstance } from 'fastify';
import { NOMBRE_COOKIE_SESION, opcionesDeCookie } from '../../sesion';

export function registrarCerrarSesion(app: FastifyInstance): void {
  app.post('/api/v1/auth/logout', async (_request, reply) => {
    return reply.clearCookie(NOMBRE_COOKIE_SESION, opcionesDeCookie()).code(204).send();
  });
}
