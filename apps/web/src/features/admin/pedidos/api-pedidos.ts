/**
 * Llamadas del panel a los slices #9 (listar pedidos para operación) y #10
 * (cambiar el estado). Viven bajo ['admin', ...]: se borran al cerrar sesión.
 */
import {
  type CambioEstadoPedido,
  type EstadoPedido,
  estadoPedidoCambiadoSchema,
  listaPedidosOperacionSchema,
} from '@restaurante/shared';
import { infiniteQueryOptions, type QueryClient } from '@tanstack/react-query';
import { pedirApi } from '../../../shared/api/cliente';

/** Cada cuánto se vuelve a preguntar por pedidos nuevos (la cocina no recarga la página). */
export const INTERVALO_REFRESCO_MS = 10_000;

const CLAVE_PEDIDOS = ['admin', 'pedidos'] as const;

export interface FiltrosPedidos {
  estados: readonly EstadoPedido[];
  busqueda: string;
}

export function consultaPedidos({ estados, busqueda }: FiltrosPedidos) {
  return infiniteQueryOptions({
    queryKey: [...CLAVE_PEDIDOS, { estados, busqueda }],
    queryFn: ({ pageParam, signal }) => {
      const parametros = new URLSearchParams();
      if (estados.length > 0) parametros.set('estado', estados.join(','));
      if (busqueda) parametros.set('q', busqueda);
      if (pageParam) parametros.set('cursor', pageParam);
      const consulta = parametros.toString();
      return pedirApi(
        `/api/v1/admin/pedidos${consulta ? `?${consulta}` : ''}`,
        listaPedidosOperacionSchema,
        { signal },
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: (pagina) => pagina.siguienteCursor,
    refetchInterval: INTERVALO_REFRESCO_MS,
  });
}

export function cambiarEstadoPedido(id: string, cambio: CambioEstadoPedido) {
  return pedirApi(`/api/v1/admin/pedidos/${id}/estado`, estadoPedidoCambiadoSchema, {
    metodo: 'PATCH',
    cuerpo: cambio,
  });
}

export function refrescarPedidos(consultas: QueryClient) {
  return consultas.invalidateQueries({ queryKey: CLAVE_PEDIDOS });
}

/** Cómo llama el PERSONAL a cada estado (la tienda usa otros textos, para el cliente). */
export const NOMBRE_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE_PAGO: 'Pendiente de pago',
  EN_PROCESO: 'En preparación',
  PAGADO: 'Pagado',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

/** El texto del botón que lleva un pedido HACIA cada estado. */
export const ACCION_HACIA: Record<EstadoPedido, string> = {
  PENDIENTE_PAGO: 'Volver a pendiente', // ninguna flecha llega aquí; existe por completitud del tipo
  EN_PROCESO: 'Empezar a preparar',
  PAGADO: 'Marcar pagado',
  ENTREGADO: 'Marcar entregado',
  CANCELADO: 'Cancelar pedido',
};

export const COLOR_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE_PAGO: 'bg-amber-100 text-amber-900',
  EN_PROCESO: 'bg-sky-100 text-sky-900',
  PAGADO: 'bg-emerald-100 text-emerald-900',
  ENTREGADO: 'bg-stone-200 text-stone-800',
  CANCELADO: 'bg-rose-100 text-rose-900',
};

/** Pestañas de la vista. "Por atender" es lo que la cocina mira todo el día. */
export const VISTAS = [
  { id: 'activos', nombre: 'Por atender', estados: ['PENDIENTE_PAGO', 'EN_PROCESO', 'PAGADO'] },
  { id: 'entregados', nombre: 'Entregados', estados: ['ENTREGADO'] },
  { id: 'cancelados', nombre: 'Cancelados', estados: ['CANCELADO'] },
  { id: 'todos', nombre: 'Todos', estados: [] },
] as const satisfies readonly { id: string; nombre: string; estados: readonly EstadoPedido[] }[];

export type IdVista = (typeof VISTAS)[number]['id'];
