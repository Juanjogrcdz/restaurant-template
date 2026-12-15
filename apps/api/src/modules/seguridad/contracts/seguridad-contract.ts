/**
 * CONTRATO PÚBLICO del módulo seguridad: los GUARDIAS que otros módulos ponen
 * delante de sus rutas administrativas. Como el vigilante de la puerta:
 *   - exigirSesion: "¿tienes un pase vigente?" → si no, 401.
 *   - exigirRol('ADMIN'): "¿tu pase es de ADMIN?" → si no, 403.
 *
 * Uso en una ruta:  app.put('/api/v1/admin/...', { preHandler: seguridad.exigirRol('ADMIN') }, ...)
 */
import type { RolAdmin } from '@restaurante/shared';
import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Dependencias } from '../../../shared/dependencias';
import { ErrorDeAplicacion } from '../../../shared/http/errores';
import type { UsuarioDeSesion } from '../sesion';

export type { UsuarioDeSesion } from '../sesion';

export interface SeguridadContract {
  /** Deja pasar a cualquier persona con sesión vigente (ADMIN u OPERADOR). */
  exigirSesion: preHandlerAsyncHookHandler;
  /** Deja pasar solo a los roles indicados (exige sesión, claro). */
  exigirRol(...roles: RolAdmin[]): preHandlerAsyncHookHandler;
  /** Quién hizo la petición. Solo en rutas protegidas por uno de los guardias. */
  usuarioDe(request: FastifyRequest): UsuarioDeSesion;
}

const sinSesion = () => new ErrorDeAplicacion(401, 'SIN_SESION', 'Inicia sesión para continuar.');

export function crearSeguridadContract({ reloj }: Pick<Dependencias, 'reloj'>): SeguridadContract {
  const exigirSesion: preHandlerAsyncHookHandler = async (request) => {
    try {
      // Lee la cookie, revisa la firma y que no haya vencido según NUESTRO
      // reloj (inyectable: las pruebas pueden "viajar en el tiempo")
      await request.jwtVerify({ clockTimestamp: reloj().getTime() });
    } catch {
      // Sin cookie, firma falsa o vencida: la misma respuesta (no se le da
      // pistas a quien está probando pases falsificados)
      throw sinSesion();
    }
  };

  return {
    exigirSesion,

    exigirRol(...roles) {
      return async function exigirRol(request, reply) {
        await exigirSesion.call(this, request, reply);
        if (!roles.includes(request.user.rol)) {
          throw new ErrorDeAplicacion(403, 'SIN_PERMISO', 'No tienes permiso para esta acción.');
        }
      };
    },

    usuarioDe(request) {
      const { sub, email, rol, exp } = request.user;
      return { id: sub, email, rol, venceEn: new Date(exp * 1000) };
    },
  };
}
