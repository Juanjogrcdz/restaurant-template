/**
 * GET /api/v1/auth/sesion — ¿quién soy? Con ella el panel sabe, al abrirse,
 * si hay una sesión vigente (la web no puede leer la cookie HttpOnly).
 */
import type { Sesion } from '@restaurante/shared';
import type { FastifyInstance } from 'fastify';
import type { SeguridadContract } from '../../contracts/seguridad-contract';

export function registrarConsultarSesion(
  app: FastifyInstance,
  { seguridad }: { seguridad: SeguridadContract },
): void {
  app.get('/api/v1/auth/sesion', { preHandler: seguridad.exigirSesion }, (request, reply) => {
    const { email, rol, venceEn } = seguridad.usuarioDe(request);
    const sesion: Sesion = { email, rol, venceEn: venceEn.toISOString() };
    return reply.send(sesion);
  });
}
