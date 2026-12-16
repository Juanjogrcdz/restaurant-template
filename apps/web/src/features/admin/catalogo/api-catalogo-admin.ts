/**
 * Llamadas del panel al catálogo. Todo lo que el panel guarda en caché vive
 * bajo la clave ['admin', ...]: al cerrar sesión se borra de un tirón.
 */
import {
  type CategoriaEntrada,
  catalogoAdminSchema,
  categoriaAdminSchema,
  disponibilidadPlatoSchema,
  type PlatoValidado,
  platoAdminSchema,
} from '@restaurante/shared';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { pedirApi } from '../../../shared/api/cliente';

export const consultaCatalogoAdmin = queryOptions({
  queryKey: ['admin', 'catalogo'],
  queryFn: ({ signal }) => pedirApi('/api/v1/admin/catalogo', catalogoAdminSchema, { signal }),
});

export function crearCategoria(categoria: CategoriaEntrada) {
  return pedirApi('/api/v1/admin/categorias', categoriaAdminSchema, {
    metodo: 'POST',
    cuerpo: categoria,
  });
}

export function editarCategoria(id: number, categoria: CategoriaEntrada) {
  return pedirApi(`/api/v1/admin/categorias/${id}`, categoriaAdminSchema, {
    metodo: 'PUT',
    cuerpo: categoria,
  });
}

export function reordenarCategorias(ids: number[]) {
  return pedirApi('/api/v1/admin/categorias/orden', z.array(categoriaAdminSchema), {
    metodo: 'PUT',
    cuerpo: { ids },
  });
}

export function guardarPlato(id: string | null, plato: PlatoValidado) {
  return id
    ? pedirApi(`/api/v1/admin/platos/${id}`, platoAdminSchema, { metodo: 'PUT', cuerpo: plato })
    : pedirApi('/api/v1/admin/platos', platoAdminSchema, { metodo: 'POST', cuerpo: plato });
}

export function cambiarDisponibilidad(id: string, disponible: boolean) {
  return pedirApi(`/api/v1/admin/platos/${id}/disponibilidad`, disponibilidadPlatoSchema, {
    metodo: 'PATCH',
    cuerpo: { disponible },
  });
}

/**
 * Tras un cambio: se recarga el catálogo del panel y se marca como viejo el
 * menú público (si el dueño abre la tienda en otra pestaña, ve lo nuevo).
 */
export function refrescarCatalogo(consultas: QueryClient) {
  return Promise.all([
    consultas.invalidateQueries({ queryKey: consultaCatalogoAdmin.queryKey }),
    consultas.invalidateQueries({ queryKey: ['catalogo'] }),
  ]);
}
