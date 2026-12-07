import { menuPublicoSchema } from '@restaurante/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { pedirApi } from '../../shared/api/cliente';

/** Cada filtro es una entrada distinta en la caché: volver a "Todos" es instantáneo. */
export function consultaMenu(etiqueta: string | null) {
  const parametros = etiqueta ? `?${new URLSearchParams({ etiqueta }).toString()}` : '';
  return queryOptions({
    queryKey: ['catalogo', 'menu', etiqueta],
    queryFn: ({ signal }) =>
      pedirApi(`/api/v1/catalogo${parametros}`, menuPublicoSchema, { signal }),
    staleTime: 60_000,
    // Al cambiar de filtro se sigue mostrando el menú anterior (atenuado) hasta
    // que llega el nuevo, en lugar de volver al esqueleto
    placeholderData: keepPreviousData,
  });
}
