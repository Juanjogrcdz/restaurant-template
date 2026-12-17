/**
 * MÁQUINA DE ESTADOS de un pedido (§4.4). Vive en el paquete compartido:
 *   - la API la APLICA (rechaza lo que no está aquí: 409 TRANSICION_INVALIDA);
 *   - la web la usa para dibujar SOLO los botones válidos.
 * Una sola fuente: si cambia una flecha, cambian ambas a la vez.
 *
 *   PENDIENTE_PAGO ──► EN_PROCESO ──► PAGADO ──► ENTREGADO
 *         │   │             │
 *         │   └─────────────┼──────────► PAGADO
 *         └─────────────────┴──────────► CANCELADO
 *
 * ENTREGADO y CANCELADO son FINALES: no salen flechas. Un pedido pagado no se
 * puede cancelar aquí (eso sería un reembolso: fuera del alcance de V1).
 */
import type { EstadoPedido } from '../types/enums';

export const TRANSICIONES_PEDIDO: Readonly<Record<EstadoPedido, readonly EstadoPedido[]>> = {
  PENDIENTE_PAGO: ['EN_PROCESO', 'PAGADO', 'CANCELADO'],
  EN_PROCESO: ['PAGADO', 'CANCELADO'],
  PAGADO: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADO: [],
};

/** A qué estados puede pasar un pedido que está en `desde`. */
export function siguientesEstados(desde: EstadoPedido): readonly EstadoPedido[] {
  return TRANSICIONES_PEDIDO[desde];
}

export function puedeTransicionar(desde: EstadoPedido, hacia: EstadoPedido): boolean {
  return TRANSICIONES_PEDIDO[desde].includes(hacia);
}

export function esEstadoFinal(estado: EstadoPedido): boolean {
  return TRANSICIONES_PEDIDO[estado].length === 0;
}
