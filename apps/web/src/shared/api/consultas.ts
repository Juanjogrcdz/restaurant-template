/**
 * Consultas compartidas por varias pantallas. `queryOptions` agrupa la clave de
 * caché y la función que pide los datos: todos los componentes que usen la
 * misma clave comparten UNA sola petición (TanStack Query la deduplica).
 */
import { perfilRestauranteSchema } from '@restaurante/shared';
import { queryOptions } from '@tanstack/react-query';
import { pedirApi } from './cliente';

export const consultaPerfilRestaurante = queryOptions({
  queryKey: ['restaurante', 'perfil'],
  queryFn: ({ signal }) => pedirApi('/api/v1/restaurante', perfilRestauranteSchema, { signal }),
  // "abiertoAhora" cambia con el reloj: se refresca cada minuto mientras la página está abierta
  staleTime: 60_000,
  refetchInterval: 60_000,
});
