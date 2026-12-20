/**
 * SLICE #13 — PUT /api/v1/auth/contrasena (ADMIN y OPERADOR).
 *
 * Cada persona cambia SU contraseña. Como cambiar la clave de la tarjeta en
 * el cajero: además de tener la tarjeta (la sesión), hay que saber la clave
 * actual. Así, quien encuentre el panel abierto en el computador del
 * restaurante no puede adueñarse de la cuenta.
 *
 * Al cambiarla:
 *   - Se sube version_sesion: TODOS los demás dispositivos quedan fuera,
 *     incluida una copia robada de la cookie (si alguien cambia su contraseña
 *     es justamente porque sospecha).
 *   - ESTE dispositivo recibe un pase nuevo con la versión nueva y el MISMO
 *     vencimiento: quien la cambió no tiene que volver a entrar, y cambiar la
 *     contraseña no sirve para alargar la sesión.
 *
 * Defensas:
 *   - Límite de intentos por usuario (el mismo cupo que el login): con una
 *     cookie robada no se puede probar contraseña tras contraseña.
 *   - Contraseña actual incorrecta → 400 (no 401: la sesión SÍ es válida, y un
 *     401 haría que la web la diera por perdida y sacara a la persona).
 *   - El UPDATE exige que el hash siga siendo el que se verificó (concurrencia
 *     optimista, como ADR-20): si dos cambios llegan a la vez, solo gana uno.
 */
import { cambioContrasenaPropiaSchema, type Sesion } from '@restaurante/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { usuariosAdmin } from '../../../../db/schema/seguridad';
import { env } from '../../../../shared/config/env';
import type { Dependencias } from '../../../../shared/dependencias';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../contracts/seguridad-contract';
import { hashearContrasena, verificarContrasena } from '../../domain/contrasenas';
import { NOMBRE_COOKIE_SESION, opcionesDeCookie } from '../../sesion';

export function registrarCambiarContrasenaPropia(
  app: FastifyInstance,
  { db, reloj, seguridad }: Pick<Dependencias, 'db' | 'reloj'> & { seguridad: SeguridadContract },
): void {
  app.put(
    '/api/v1/auth/contrasena',
    {
      preHandler: seguridad.exigirSesion,
      config: {
        // La clave del límite la pone el limitador global: con un pase de
        // firma válida, el cupo es del USUARIO (ADR-22)
        rateLimit: { max: env.LIMITE_INICIO_SESION_POR_15_MINUTOS, timeWindow: '15 minutes' },
      },
    },
    async (request, reply) => {
      const { actual, nueva } = cambioContrasenaPropiaSchema.parse(request.body);
      const { id, email, rol, venceEn } = seguridad.usuarioDe(request);

      const [guardado] = await db
        .select({ passwordHash: usuariosAdmin.passwordHash })
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.id, id))
        .limit(1);
      // El guardia acaba de confirmar que la cuenta existe y está activa
      if (!guardado || !(await verificarContrasena(guardado.passwordHash, actual))) {
        throw new ErrorDeAplicacion(
          400,
          'CONTRASENA_ACTUAL_INCORRECTA',
          'Tu contraseña actual no es correcta.',
        );
      }

      const passwordHash = await hashearContrasena(nueva);
      const [actualizado] = await db
        .update(usuariosAdmin)
        .set({ passwordHash, versionSesion: sql`${usuariosAdmin.versionSesion} + 1` })
        .where(and(eq(usuariosAdmin.id, id), eq(usuariosAdmin.passwordHash, guardado.passwordHash)))
        .returning({ versionSesion: usuariosAdmin.versionSesion });
      if (!actualizado) {
        throw new ErrorDeAplicacion(
          409,
          'CONTRASENA_CAMBIADA',
          'Tu contraseña se cambió desde otro lugar mientras tanto. Vuelve a iniciar sesión.',
        );
      }

      const pase = await reply.jwtSign(
        {
          sub: id,
          email,
          rol,
          exp: Math.floor(venceEn.getTime() / 1000),
          ver: actualizado.versionSesion,
        },
        { clockTimestamp: reloj().getTime() },
      );
      const sesion: Sesion = { email, rol, venceEn: venceEn.toISOString() };
      return reply.setCookie(NOMBRE_COOKIE_SESION, pase, opcionesDeCookie(venceEn)).send(sesion);
    },
  );
}
