/**
 * MÁQUINA DE ESTADOS de una unidad de servicio del salón: una mesa suelta o
 * una unión de mesas (docs/ESPECIFICACION_APP.md §2.3). Como la de pedidos,
 * vive en el paquete compartido:
 *   - la API la APLICA (rechaza lo que no está aquí: 409 TRANSICION_INVALIDA);
 *   - la app y el panel la usan para dibujar SOLO los botones válidos.
 *
 *   LIBRE ──► RESERVADA ──► OCUPADA ──► LIBRE
 *     │           │                       ▲
 *     │           └──► LIBRE (no llegó)   │
 *     └──────────────► OCUPADA ───────────┘
 *
 * No hay estados finales: una mesa siempre vuelve a quedar libre. Lo que NO
 * existe es OCUPADA → RESERVADA: una mesa con gente no se aparta para otros.
 */
import type { EstadoMesa } from '../types/enums';

export const TRANSICIONES_MESA: Readonly<Record<EstadoMesa, readonly EstadoMesa[]>> = {
  LIBRE: ['OCUPADA', 'RESERVADA'],
  RESERVADA: ['OCUPADA', 'LIBRE'],
  OCUPADA: ['LIBRE'],
};

/** A qué estados puede pasar una unidad que está en `desde`. */
export function siguientesEstadosMesa(desde: EstadoMesa): readonly EstadoMesa[] {
  return TRANSICIONES_MESA[desde];
}

export function puedeTransicionarMesa(desde: EstadoMesa, hacia: EstadoMesa): boolean {
  return TRANSICIONES_MESA[desde].includes(hacia);
}
