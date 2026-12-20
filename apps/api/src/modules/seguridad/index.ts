/**
 * Punto de entrada del módulo seguridad: registra los plugins de cookies y
 * JWT y las rutas de sesión. Solo lo usa app.ts.
 */
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import type { FastifyInstance } from 'fastify';
import { env } from '../../shared/config/env';
import type { Dependencias } from '../../shared/dependencias';
import type { RestauranteContract } from '../restaurante/contracts/restaurante-contract';
import type { SeguridadContract } from './contracts/seguridad-contract';
import { registrarCambiarContrasenaPropia } from './features/cambiar-contrasena-propia/cambiar-contrasena-propia';
import { registrarCerrarSesion } from './features/cerrar-sesion/cerrar-sesion';
import { registrarCerrarSesionEnTodos } from './features/cerrar-sesion-en-todos/cerrar-sesion-en-todos';
import { registrarConsultarSesion } from './features/consultar-sesion/consultar-sesion';
import { registrarGestionarUsuarios } from './features/gestionar-usuarios/gestionar-usuarios';
import { registrarIniciarSesion } from './features/iniciar-sesion/iniciar-sesion';
import { NOMBRE_COOKIE_SESION } from './sesion';

export async function registrarModuloSeguridad(
  app: FastifyInstance,
  dependencias: Dependencias,
  contratos: { restaurante: RestauranteContract; seguridad: SeguridadContract },
): Promise<void> {
  await app.register(cookie);
  await app.register(jwt, {
    secret: env.SESION_SECRETO,
    // El pase SOLO se acepta desde la cookie (no por el encabezado
    // Authorization): un único camino, el más difícil de robar
    cookie: { cookieName: NOMBRE_COOKIE_SESION, signed: false },
    verify: { onlyCookie: true, algorithms: ['HS256'] },
    sign: { algorithm: 'HS256' },
  });

  // Las respuestas del panel y de la sesión son PRIVADAS: que ningún navegador
  // ni proxy intermedio las guarde (un computador compartido, el proxy de una
  // empresa...). Se aplica por prefijo: también a las rutas que se agreguen
  // en el futuro, incluidas sus respuestas de error.
  app.addHook('onSend', async (request, reply) => {
    if (/^\/api\/v1\/(admin|auth)\//.test(request.url)) {
      void reply.header('Cache-Control', 'no-store');
    }
  });

  registrarIniciarSesion(app, { ...dependencias, restaurante: contratos.restaurante });
  registrarCerrarSesion(app);
  registrarCerrarSesionEnTodos(app, { db: dependencias.db, seguridad: contratos.seguridad });
  registrarConsultarSesion(app, { seguridad: contratos.seguridad });
  registrarGestionarUsuarios(app, { db: dependencias.db, seguridad: contratos.seguridad });
  registrarCambiarContrasenaPropia(app, { ...dependencias, seguridad: contratos.seguridad });
}
