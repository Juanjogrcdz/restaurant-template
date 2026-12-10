/**
 * Peticiones del módulo de pedidos: crear (POST) y consultar el estado (GET).
 */
import {
  type CrearPedido,
  type EstadoPedido,
  pedidoCreadoSchema,
  pedidoPublicoSchema,
} from '@restaurante/shared';
import { queryOptions } from '@tanstack/react-query';
import { pedirApi } from '../../shared/api/cliente';

/** Estados en los que el pedido ya no cambia: no hace falta seguir preguntando. */
const ESTADOS_FINALES: readonly EstadoPedido[] = ['ENTREGADO', 'CANCELADO'];

/** Cada cuánto se vuelve a consultar el estado mientras la página está abierta. */
export const INTERVALO_SEGUIMIENTO_MS = 30_000;

export function enviarPedido(pedido: CrearPedido) {
  return pedirApi('/api/v1/pedidos', pedidoCreadoSchema, { metodo: 'POST', cuerpo: pedido });
}

export function consultaPedido(codigo: string) {
  return queryOptions({
    queryKey: ['pedidos', codigo],
    queryFn: ({ signal }) =>
      pedirApi(`/api/v1/pedidos/${encodeURIComponent(codigo)}`, pedidoPublicoSchema, { signal }),
    // Como mirar el tablero de turnos del banco cada tanto: el estado lo cambia
    // el restaurante desde su panel. Al volver de WhatsApp (la pestaña recupera
    // el foco) TanStack Query también refresca solo.
    refetchInterval: (consulta) => {
      const estado = consulta.state.data?.estado;
      return estado && ESTADOS_FINALES.includes(estado) ? false : INTERVALO_SEGUIMIENTO_MS;
    },
  });
}

/**
 * ¿Es de verdad un enlace de WhatsApp? Defensa en profundidad: la URL viene
 * de nuestra API, pero si algún día alguien lograra alterarla, el botón no
 * llevaría a ningún sitio extraño (ni ejecutaría un `javascript:`).
 */
export function esEnlaceDeWhatsapp(url: string): boolean {
  try {
    const enlace = new URL(url);
    return enlace.protocol === 'https:' && enlace.hostname === 'wa.me';
  } catch {
    return false;
  }
}
