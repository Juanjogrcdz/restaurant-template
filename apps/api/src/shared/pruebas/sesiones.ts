/**
 * PREPARACIÓN DE SESIONES para pruebas de rutas protegidas (de cualquier
 * módulo): crea usuarios del panel con contraseña conocida e inicia sesión.
 *
 * Usa la ruta REAL de login (no fabrica pases a mano): si el login cambia,
 * estas pruebas lo notan.
 */
import type { RolAdmin } from '@restaurante/shared';
import type { FastifyInstance } from 'fastify';
import { usuariosAdmin } from '../../db/schema/seguridad';
import { hashearContrasena } from '../../modules/seguridad/domain/contrasenas';
import type { BaseDeDatos } from '../db/cliente';

export interface Credenciales {
  email: string;
  contrasena: string;
}

/** Crea un usuario del panel (dentro de la transacción de la prueba). */
export async function crearUsuarioDePrueba(
  baseDeDatos: BaseDeDatos,
  rol: RolAdmin,
  email = `${rol.toLowerCase()}@prueba.test`,
): Promise<Credenciales> {
  const contrasena = `Clave-de-${rol}-123`;
  await baseDeDatos
    .insert(usuariosAdmin)
    .values({ email, rol, passwordHash: await hashearContrasena(contrasena) });
  return { email, contrasena };
}

/** Inicia sesión y devuelve la cookie lista para `app.inject({ cookies })`. */
export async function iniciarSesion(
  app: FastifyInstance,
  credenciales: Credenciales,
): Promise<{ sesion: string }> {
  const respuesta = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: credenciales,
  });
  const cookie = respuesta.cookies.find((c) => c.name === 'sesion');
  if (respuesta.statusCode !== 200 || !cookie) {
    throw new Error(`No se pudo iniciar sesión (${respuesta.statusCode}): ${respuesta.body}`);
  }
  return { sesion: cookie.value };
}
