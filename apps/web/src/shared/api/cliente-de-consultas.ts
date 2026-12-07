import { QueryClient } from '@tanstack/react-query';
import { esReintentable } from './cliente';

/** Reintentos máximos: con la espera exponencial suman ~30 s, lo que tarda un cold start. */
const MAX_REINTENTOS = 5;

export function crearClienteDeConsultas(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Reintenta solo los errores pasajeros (servidor dormido, sin red)
        retry: (intentos, error) => intentos < MAX_REINTENTOS && esReintentable(error),
        // 1 s, 2 s, 4 s, 8 s, 16 s: como tocar a una puerta cada vez con más paciencia
        retryDelay: (intento) => Math.min(1000 * 2 ** intento, 16_000),
      },
    },
  });
}
