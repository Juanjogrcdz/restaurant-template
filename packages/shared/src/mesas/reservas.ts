/**
 * MÁQUINA DE ESTADOS de una reserva (docs/ESPECIFICACION_APP.md §2.5):
 *
 *   PENDIENTE ──► LLEGO       (el grupo llegó: sus mesas pasan a OCUPADA)
 *       │──────► NO_LLEGO     (no vino: sus mesas reservadas vuelven a LIBRE)
 *       └──────► CANCELADA    (avisó que no viene: igual que NO_LLEGO)
 *
 * Las tres salidas son FINALES: una reserva cerrada no se reabre (se crea otra).
 */
import type { EstadoReserva } from '../types/enums';

export const TRANSICIONES_RESERVA: Readonly<Record<EstadoReserva, readonly EstadoReserva[]>> = {
  PENDIENTE: ['LLEGO', 'NO_LLEGO', 'CANCELADA'],
  LLEGO: [],
  NO_LLEGO: [],
  CANCELADA: [],
};

export function puedeTransicionarReserva(desde: EstadoReserva, hacia: EstadoReserva): boolean {
  return TRANSICIONES_RESERVA[desde].includes(hacia);
}

/**
 * AVISOS al guardar una reserva: no bloquean, el personal decide (§2.5).
 *   - Cruce: otra reserva pendiente usa alguna de las mesas en ±2 horas.
 */
export const VENTANA_CRUCE_MINUTOS = 120;
/** La agenda resalta las reservas que empiezan en esta ventana (ADR-29). */
export const VENTANA_PROXIMA_MINUTOS = 60;
/** Una reserva puede registrarse con este margen hacia atrás (llegó un poco antes de anotarla). */
export const MARGEN_PASADO_MINUTOS = 15;
