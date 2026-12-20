/**
 * SESIÓN del panel vista desde la web.
 *
 * La cookie es HttpOnly: JavaScript NO puede leerla (esa es su gracia). Para
 * saber "¿quién soy?", la web le pregunta a la API (GET /api/v1/auth/sesion).
 * Un 401 aquí no es un error: significa "nadie ha iniciado sesión" → null.
 *
 * Vive en shared/api porque el cliente de consultas también la usa: si
 * CUALQUIER petición del panel responde 401 SIN_SESION (la sesión venció a
 * mitad de una tarea), se marca la sesión como cerrada y el panel lleva a la
 * página de ingreso.
 */
import {
  type CambioContrasenaPropia,
  type InicioSesionEntrada,
  type Sesion,
  sesionSchema,
} from '@restaurante/shared';
import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { ErrorDeApi, pedirApi } from './cliente';

export const CLAVE_SESION = ['sesion'] as const;

export const consultaSesion = queryOptions({
  queryKey: CLAVE_SESION,
  queryFn: async ({ signal }): Promise<Sesion | null> => {
    try {
      return await pedirApi('/api/v1/auth/sesion', sesionSchema, { signal });
    } catch (error) {
      if (error instanceof ErrorDeApi && error.estado === 401) return null;
      throw error;
    }
  },
  // La sesión no cambia sola mientras se navega por el panel: el vencimiento
  // lo vigila un temporizador (LayoutPanel) y el cierre lo hace la propia web
  staleTime: Number.POSITIVE_INFINITY,
});

export function iniciarSesion(credenciales: InicioSesionEntrada) {
  return pedirApi('/api/v1/auth/login', sesionSchema, { metodo: 'POST', cuerpo: credenciales });
}

/** Cierra la sesión de ESTE dispositivo. */
export function cerrarSesion() {
  // Responde 204 sin cuerpo: no hay nada que validar
  return pedirApi('/api/v1/auth/logout', z.unknown(), { metodo: 'POST' });
}

/** Cierra la sesión en TODOS los dispositivos (invalida cualquier copia del pase). */
export function cerrarSesionEnTodos() {
  return pedirApi('/api/v1/auth/logout/todos', z.unknown(), { metodo: 'POST' });
}

/**
 * Cambia la contraseña de quien tiene la sesión. La API cierra sus OTROS
 * dispositivos y entrega a este un pase nuevo (mismo vencimiento).
 */
export function cambiarMiContrasena(cambio: CambioContrasenaPropia) {
  return pedirApi('/api/v1/auth/contrasena', sesionSchema, { metodo: 'PUT', cuerpo: cambio });
}

/** ¿Este error significa "tu sesión ya no vale"? */
export function esSesionPerdida(error: unknown): boolean {
  return error instanceof ErrorDeApi && error.codigo === 'SIN_SESION';
}
