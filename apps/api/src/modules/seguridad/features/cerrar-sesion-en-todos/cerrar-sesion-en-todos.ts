/**
 * POST /api/v1/auth/logout/todos — cierra la sesión en TODOS los dispositivos.
 *
 * Sube la "edición" de pases del usuario (version_sesion + 1). Todo pase
 * emitido antes, en este computador, en el celular o en manos de alguien que
 * lo copió, deja de servir en su siguiente petición. Como cambiar la cerradura:
 * todas las llaves viejas quedan inútiles a la vez, sin buscarlas una por una.
 *
 * Exige sesión: solo el dueño de la cuenta puede cerrar sus propias sesiones.
 */
import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { usuariosAdmin } from '../../../../db/schema/seguridad';
import type { Dependencias } from '../../../../shared/dependencias';
import type { SeguridadContract } from '../../contracts/seguridad-contract';
import { NOMBRE_COOKIE_SESION, opcionesDeCookie } from '../../sesion';

export function registrarCerrarSesionEnTodos(
  app: FastifyInstance,
  { db, seguridad }: Pick<Dependencias, 'db'> & { seguridad: SeguridadContract },
): void {
  app.post(
    '/api/v1/auth/logout/todos',
    { preHandler: seguridad.exigirSesion },
    async (request, reply) => {
      const { id } = seguridad.usuarioDe(request);
      await db
        .update(usuariosAdmin)
        // Se suma en la base de datos (no "leer y escribir"): si dos cierres
        // llegan a la vez, ninguno pisa al otro
        .set({ versionSesion: sql`${usuariosAdmin.versionSesion} + 1` })
        .where(eq(usuariosAdmin.id, id));
      return reply.clearCookie(NOMBRE_COOKIE_SESION, opcionesDeCookie()).code(204).send();
    },
  );
}
