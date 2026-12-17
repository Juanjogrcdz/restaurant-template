/**
 * Convierte los errores de validación (de Zod en el navegador, o los
 * `detalles` de un 400 VALIDACION de la API) en "un mensaje por campo".
 */
import { z } from 'zod';
import { ErrorDeApi } from '../../shared/api/cliente';
import { mensajeAmigable } from '../../shared/ui/mensaje-de-error';

export type ErroresPorCampo = Record<string, string | undefined>;

export function erroresDeZod(error: z.ZodError): ErroresPorCampo {
  const errores: ErroresPorCampo = {};
  for (const problema of error.issues) {
    // "horarios.3.horaCierre" → la clave completa; el primer mensaje gana
    const clave = problema.path.join('.') || 'formulario';
    errores[clave] ??= problema.message;
  }
  return errores;
}

const detallesDeValidacion = z.object({
  fieldErrors: z.record(z.string(), z.array(z.string()).optional()),
});

/** Errores por campo que vienen en un 400 VALIDACION de la API (si los hay). */
export function erroresDelServidor(error: unknown): ErroresPorCampo {
  if (!(error instanceof ErrorDeApi) || error.codigo !== 'VALIDACION') return {};
  const detalles = detallesDeValidacion.safeParse(error.detalles);
  if (!detalles.success) return {};
  return Object.fromEntries(
    Object.entries(detalles.data.fieldErrors).map(([campo, mensajes]) => [campo, mensajes?.[0]]),
  );
}

/**
 * Mensaje para un error al GUARDAR algo en el panel. Los errores de negocio de
 * la API (4xx: "No existen estas etiquetas: keto.") ya vienen redactados para
 * personas; los demás (sin red, servidor caído) se traducen al mensaje general.
 */
export function mensajeDeAccion(error: unknown): string {
  if (
    error instanceof ErrorDeApi &&
    error.estado !== null &&
    error.estado >= 400 &&
    error.estado < 500 &&
    error.codigo !== 'VALIDACION'
  ) {
    return error.message;
  }
  if (error instanceof ErrorDeApi && error.codigo === 'VALIDACION') {
    return 'Revisa los campos marcados.';
  }
  return mensajeAmigable(error);
}
