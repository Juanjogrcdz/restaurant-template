/**
 * SLICE #11 — POST /api/v1/auth/login (público).
 *
 * Verifica email + contraseña y, si son correctos, entrega la cookie de sesión.
 *
 * Tres defensas contra quien intenta adivinar:
 *   1. Mismo mensaje si el email no existe o si la contraseña está mal: no se
 *      revela qué emails tienen cuenta.
 *   2. Mismo TIEMPO en ambos casos: si el email no existe, igual se verifica
 *      una contraseña contra un hash de mentira. Sin esto, la respuesta rápida
 *      ("ni siquiera revisó la contraseña") delataría que el email no existe.
 *   3. Límite de intentos por IP (5 cada 15 min, §5.1).
 *
 * Una cuenta desactivada recibe 403 CUENTA_DESACTIVADA, pero SOLO si la
 * contraseña es correcta: a un desconocido no se le revela nada.
 */
import { inicioSesionSchema, type Sesion } from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { usuariosAdmin } from '../../../../db/schema/seguridad';
import { env } from '../../../../shared/config/env';
import type { Dependencias } from '../../../../shared/dependencias';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { RestauranteContract } from '../../../restaurante/contracts/restaurante-contract';
import { hashearContrasena, verificarContrasena } from '../../domain/contrasenas';
import { calcularVencimientoSesion } from '../../domain/vencimiento-sesion';
import { NOMBRE_COOKIE_SESION, opcionesDeCookie } from '../../sesion';

interface DependenciasIniciarSesion extends Dependencias {
  restaurante: RestauranteContract;
}

/** Hash de una contraseña que nadie tiene: se usa cuando el email no existe. */
const hashDeMentira = hashearContrasena('contrasena-de-relleno-para-igualar-tiempos');

const credencialesInvalidas = () =>
  new ErrorDeAplicacion(401, 'CREDENCIALES_INVALIDAS', 'Email o contraseña incorrectos.');

export function registrarIniciarSesion(
  app: FastifyInstance,
  { db, reloj, restaurante }: DependenciasIniciarSesion,
): void {
  app.post(
    '/api/v1/auth/login',
    {
      config: {
        rateLimit: {
          max: env.LIMITE_INICIO_SESION_POR_15_MINUTOS,
          timeWindow: '15 minutes',
          // SIEMPRE por IP, tenga o no un pase: quien ya inició sesión no debe
          // poder "estrenar" un cupo aparte para probar contraseñas
          keyGenerator: (request) => `ip:${request.ip}`,
        },
      },
    },
    async (request, reply) => {
      const { email, contrasena } = inicioSesionSchema.parse(request.body);

      const [usuario] = await db
        .select()
        .from(usuariosAdmin)
        .where(sql`lower(${usuariosAdmin.email}) = ${email}`)
        .limit(1);

      const contrasenaCorrecta = await verificarContrasena(
        usuario?.passwordHash ?? (await hashDeMentira),
        contrasena,
      );
      if (!usuario || !contrasenaCorrecta) throw credencialesInvalidas();
      if (!usuario.activo) {
        throw new ErrorDeAplicacion(
          403,
          'CUENTA_DESACTIVADA',
          'Tu cuenta está desactivada. Habla con el administrador del restaurante.',
        );
      }

      const ahora = reloj();
      const venceEn = calcularVencimientoSesion(ahora, await restaurante.obtenerZonaHoraria());
      const pase = await reply.jwtSign(
        {
          sub: usuario.id,
          email: usuario.email,
          rol: usuario.rol,
          exp: Math.floor(venceEn.getTime() / 1000),
          ver: usuario.versionSesion,
        },
        { clockTimestamp: ahora.getTime() },
      );

      const sesion: Sesion = {
        email: usuario.email,
        rol: usuario.rol,
        venceEn: venceEn.toISOString(),
      };
      return reply.setCookie(NOMBRE_COOKIE_SESION, pase, opcionesDeCookie(venceEn)).send(sesion);
    },
  );
}
