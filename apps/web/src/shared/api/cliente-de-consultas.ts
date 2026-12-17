import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { esReintentable } from './cliente';
import { CLAVE_SESION, esSesionPerdida } from './sesion';

/** Reintentos máximos: con la espera exponencial suman ~30 s, lo que tarda un cold start. */
const MAX_REINTENTOS = 5;

export function crearClienteDeConsultas(): QueryClient {
  // Si una consulta o una acción del panel responde 401 SIN_SESION (la sesión
  // venció o se cerró en otra pestaña), se olvida la sesión: las rutas
  // protegidas lo notan y llevan a la página de ingreso. En la tienda pública
  // nunca ocurre (sus rutas no piden sesión).
  const alFallar = (error: unknown) => {
    if (esSesionPerdida(error)) cliente.setQueryData(CLAVE_SESION, null);
  };

  const cliente: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: alFallar }),
    mutationCache: new MutationCache({ onError: alFallar }),
    defaultOptions: {
      queries: {
        // Reintenta solo los errores pasajeros (servidor dormido, sin red)
        retry: (intentos, error) => intentos < MAX_REINTENTOS && esReintentable(error),
        // 1 s, 2 s, 4 s, 8 s, 16 s: como tocar a una puerta cada vez con más paciencia
        retryDelay: (intento) => Math.min(1000 * 2 ** intento, 16_000),
      },
    },
  });
  return cliente;
}
