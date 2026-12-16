/**
 * CLIENTE HTTP de la web.
 *
 * Cada respuesta se valida con el MISMO esquema Zod que usa la API (paquete
 * shared). Es como el control de calidad en la puerta de una bodega: si el
 * proveedor (la API) cambia el empaque sin avisar, la mercancía se rechaza en la
 * puerta con un error claro, en vez de romper un componente tres pantallas después.
 */
import { errorApiSchema } from '@restaurante/shared';
import type { z } from 'zod';

const URL_API = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

/** Códigos de error propios del cliente (los de la API llegan tal cual). */
export const CODIGOS_CLIENTE = {
  SIN_CONEXION: 'SIN_CONEXION',
  RESPUESTA_INVALIDA: 'RESPUESTA_INVALIDA',
  ERROR_DESCONOCIDO: 'ERROR_DESCONOCIDO',
} as const;

export class ErrorDeApi extends Error {
  constructor(
    /** Código HTTP; `null` si nunca llegó una respuesta (sin red, servidor apagado). */
    readonly estado: number | null,
    readonly codigo: string,
    mensaje: string,
    /** Información extra de la API (p. ej. qué platos se agotaron). */
    readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorDeApi';
  }
}

/** Lee el cuerpo como JSON sin explotar si viene vacío o no es JSON. */
async function leerJson(respuesta: Response): Promise<unknown> {
  try {
    return await respuesta.json();
  } catch {
    return undefined;
  }
}

export interface OpcionesPeticion {
  signal?: AbortSignal;
  /** Por defecto GET. Con `cuerpo` se envía como JSON. */
  metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH';
  cuerpo?: unknown;
}

/**
 * Petición a la API validando la respuesta con `esquema`.
 * Siempre lanza `ErrorDeApi` (nunca un error genérico), así la interfaz tiene
 * una sola forma de decidir qué mensaje mostrar.
 */
export async function pedirApi<Esquema extends z.ZodType>(
  ruta: string,
  esquema: Esquema,
  opciones: OpcionesPeticion = {},
): Promise<z.output<Esquema>> {
  const conCuerpo = opciones.cuerpo !== undefined;
  let respuesta: Response;
  try {
    respuesta = await fetch(`${URL_API}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(conCuerpo && { 'Content-Type': 'application/json' }),
      },
      ...(conCuerpo && { body: JSON.stringify(opciones.cuerpo) }),
      signal: opciones.signal,
    });
  } catch (error) {
    // La cancelación (el usuario salió de la página) no es un error de red
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ErrorDeApi(
      null,
      CODIGOS_CLIENTE.SIN_CONEXION,
      'No pudimos conectar con el servidor.',
    );
  }

  const cuerpo = await leerJson(respuesta);

  if (!respuesta.ok) {
    const errorConocido = errorApiSchema.safeParse(cuerpo);
    if (errorConocido.success) {
      const { codigo, mensaje, detalles } = errorConocido.data.error;
      throw new ErrorDeApi(respuesta.status, codigo, mensaje, detalles);
    }
    // Ej.: un proxy o balanceador respondió con HTML en lugar de nuestra API
    throw new ErrorDeApi(
      respuesta.status,
      CODIGOS_CLIENTE.ERROR_DESCONOCIDO,
      `El servidor respondió con el código ${respuesta.status}.`,
    );
  }

  const datos = esquema.safeParse(cuerpo);
  if (!datos.success) {
    // Contrato roto: la API y la web no están de acuerdo. Se avisa en consola
    // para el desarrollador; al usuario solo le llega un mensaje amable.
    console.error(`Respuesta de ${ruta} no cumple el contrato:`, datos.error.issues);
    throw new ErrorDeApi(
      respuesta.status,
      CODIGOS_CLIENTE.RESPUESTA_INVALIDA,
      'Recibimos datos inesperados del servidor.',
    );
  }
  return datos.data;
}

/**
 * ¿Vale la pena reintentar? Sí cuando el problema puede ser pasajero: sin red,
 * o el servidor gratuito despertando (cold start, errores 5xx). No cuando la
 * petición está mal (4xx) o el restaurante no está configurado: reintentar
 * daría lo mismo.
 */
export function esReintentable(error: unknown): boolean {
  if (!(error instanceof ErrorDeApi)) return false;
  if (error.estado === null) return true;
  return error.estado >= 500 && error.codigo !== 'RESTAURANTE_NO_CONFIGURADO';
}
