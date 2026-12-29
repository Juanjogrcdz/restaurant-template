/** Errores que comparten varios slices del módulo mesas. */
import { ErrorDeAplicacion } from '../../shared/http/errores';

export const mesaNoEncontrada = () =>
  new ErrorDeAplicacion(404, 'MESA_NO_ENCONTRADA', 'Esa mesa no existe.');

export const unionNoEncontrada = () =>
  new ErrorDeAplicacion(
    404,
    'UNION_NO_ENCONTRADA',
    'Esas mesas ya no están unidas. Actualiza el salón para ver cómo está ahora.',
  );

/** Cómo se nombra cada estado en los mensajes. */
export const NOMBRE_DE_ESTADO = {
  LIBRE: 'libre',
  OCUPADA: 'ocupada',
  RESERVADA: 'reservada',
} as const;
