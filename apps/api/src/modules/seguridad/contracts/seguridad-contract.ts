/**
 * CONTRATO PÚBLICO del módulo seguridad: los GUARDIAS que otros módulos ponen
 * delante de sus rutas administrativas. Como el vigilante de la puerta:
 *   - exigirSesion: "¿tienes un pase vigente?" → si no, 401.
 *   - exigirRol('ADMIN'): "¿eres ADMIN?" → si no, 403.
 *
 * Doble revisión (ADR-18):
 *   1. El SELLO del pase (firma + vencimiento): sin tocar la base de datos.
 *   2. La LISTA del vigilante: ¿la cuenta sigue activa y el pase es de la
 *      edición vigente? Así un pase copiado, o el de alguien desactivado,
 *      deja de servir al instante. El rol también se lee de aquí: si el
 *      ADMIN te cambia a OPERADOR, aplica en tu siguiente clic.
 *
 * Uso en una ruta:  app.put('/api/v1/admin/...', { preHandler: seguridad.exigirRol('ADMIN') }, ...)
 */
import type { RolAdmin } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import { usuariosAdmin } from '../../../db/schema/seguridad';
import type { Dependencias } from '../../../shared/dependencias';
import { ErrorDeAplicacion } from '../../../shared/http/errores';
import { type CargaDeSesion, NOMBRE_COOKIE_SESION, type UsuarioDeSesion } from '../sesion';

export type { UsuarioDeSesion } from '../sesion';

export interface SeguridadContract {
  /** Deja pasar a cualquier persona con sesión vigente (ADMIN u OPERADOR). */
  exigirSesion: preHandlerAsyncHookHandler;
  /** Deja pasar solo a los roles indicados (exige sesión, claro). */
  exigirRol(...roles: RolAdmin[]): preHandlerAsyncHookHandler;
  /** Quién hizo la petición. Solo en rutas protegidas por uno de los guardias. */
  usuarioDe(request: FastifyRequest): UsuarioDeSesion;
  /**
   * Id del usuario si la petición trae un pase con FIRMA válida y vigente;
   * si no, null. No consulta la base de datos (no dice si sigue activo): sirve
   * para contar el límite de solicitudes por persona, que se revisa ANTES que
   * los guardias. Una cookie inventada no tiene firma válida → null.
   */
  idDeSolicitante(request: FastifyRequest): string | null;
}

const sinSesion = () => new ErrorDeAplicacion(401, 'SIN_SESION', 'Inicia sesión para continuar.');

export function crearSeguridadContract({ db, reloj }: Dependencias): SeguridadContract {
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

    const pase = request.user;
    const [usuario] = await db
      .select({
        email: usuariosAdmin.email,
        rol: usuariosAdmin.rol,
        activo: usuariosAdmin.activo,
        versionSesion: usuariosAdmin.versionSesion,
      })
      .from(usuariosAdmin)
      .where(eq(usuariosAdmin.id, pase.sub))
      .limit(1);
    // Cuenta borrada o desactivada, o pase de una edición anterior ("cerrar
    // en todos los dispositivos"): la misma respuesta que un pase falso
    if (!usuario?.activo || usuario.versionSesion !== pase.ver) throw sinSesion();

    // Lo que dice la base de datos manda sobre lo que dice el pase
    request.user = { ...pase, email: usuario.email, rol: usuario.rol };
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

    idDeSolicitante(request) {
      const pase = request.cookies[NOMBRE_COOKIE_SESION];
      if (!pase) return null;
      try {
        return request.server.jwt.verify<CargaDeSesion>(pase, {
          clockTimestamp: reloj().getTime(),
        }).sub;
      } catch {
        return null;
      }
    },

    usuarioDe(request) {
      const { sub, email, rol, exp } = request.user;
      return { id: sub, email, rol, venceEn: new Date(exp * 1000) };
    },
  };
}
