/**
 * La SESIÓN del panel: un "pase" firmado (JWT) dentro de una cookie.
 *
 * - JWT: un texto con datos (quién es, qué rol tiene, hasta cuándo vale) y una
 *   FIRMA hecha con SESION_SECRETO. Cualquiera puede leer los datos, pero nadie
 *   puede cambiarlos (por ejemplo, rol OPERADOR → ADMIN) sin romper la firma.
 *   Como un billete: se ve a simple vista, pero los sellos no se pueden copiar.
 * - Cookie HttpOnly: el navegador la guarda y la envía sola, pero JavaScript
 *   NO puede leerla. Si algún día se colara un script malicioso en la página,
 *   no podría llevarse la sesión.
 */
import type { RolAdmin } from '@restaurante/shared';
import type { CookieSerializeOptions } from '@fastify/cookie';
import { env } from '../../shared/config/env';

export const NOMBRE_COOKIE_SESION = 'sesion';

/** Quién está detrás de una petición con sesión válida. */
export interface UsuarioDeSesion {
  id: string;
  email: string;
  rol: RolAdmin;
  /** Cuándo vence su sesión. */
  venceEn: Date;
}

/** Lo que viaja DENTRO del JWT (nombres cortos estándar: sub = sujeto, exp = vence). */
export interface CargaDeSesion {
  sub: string;
  email: string;
  rol: RolAdmin;
  /** Segundos desde 1970 (formato estándar de JWT). */
  exp: number;
  /** Versión de sesión del usuario cuando se emitió el pase (ver usuarios_admin). */
  ver: number;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: CargaDeSesion;
    user: CargaDeSesion;
  }
}

export function opcionesDeCookie(venceEn?: Date): CookieSerializeOptions {
  return {
    httpOnly: true, // JavaScript no la puede leer
    // Solo por HTTPS en producción. En desarrollo se usa http://localhost
    // (los navegadores igual lo tratan como seguro)
    secure: env.NODE_ENV === 'production',
    // Strict: el navegador NO la envía si la petición nace en otro sitio. Un
    // sitio malicioso no puede "usar" la sesión del dueño a sus espaldas (CSRF)
    sameSite: 'strict',
    path: '/api', // solo viaja a la API, no con cada imagen o archivo de la web
    ...(venceEn && { expires: venceEn }),
  };
}
