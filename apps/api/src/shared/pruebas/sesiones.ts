/**
 * PREPARACIÓN DE SESIONES para pruebas de rutas protegidas (de cualquier
 * módulo): crea usuarios del panel con contraseña conocida e inicia sesión.
 *
 * Usa la ruta REAL de login (no fabrica pases a mano): si el login cambia,
 * estas pruebas lo notan.
 */
import type { RolAdmin } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import { construirApp } from '../../app';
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

/**
 * Borra un usuario de prueba por email. Para las pruebas que usan conexiones
 * REALES (concurrencia), fuera de una transacción desechable.
 *
 * Esos usuarios se guardan DE VERDAD mientras dura la prueba y los demás
 * archivos (que corren en paralelo) pueden verlos: usa el dominio
 * `@carrera.test`, nunca `@prueba.test`, que es el que cuentan las pruebas de
 * la lista del equipo.
 */
export async function borrarUsuarioDePrueba(baseDeDatos: BaseDeDatos, email: string) {
  await baseDeDatos.delete(usuariosAdmin).where(eq(usuariosAdmin.email, email));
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

export type Pedir = (opciones: InjectOptions) => Promise<LightMyRequestResponse>;

/**
 * Corre `prueba` con una app real y una función `pedir` que ya lleva la cookie
 * de un usuario del rol indicado (o ninguna, con `null`). Cierra la app al
 * final. Pensado para usarse dentro de enTransaccionDesechable.
 */
export async function comoUsuario(
  baseDeDatos: BaseDeDatos,
  rol: RolAdmin | null,
  prueba: (pedir: Pedir) => Promise<void>,
  reloj?: () => Date,
): Promise<void> {
  const app = await construirApp({ db: baseDeDatos, ...(reloj && { reloj }) });
  try {
    const cookies = rol
      ? await iniciarSesion(app, await crearUsuarioDePrueba(baseDeDatos, rol))
      : {};
    await prueba((opciones) => app.inject({ ...opciones, cookies }));
  } finally {
    await app.close();
  }
}
