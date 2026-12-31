/**
 * ¿Cómo se llevan las mesas de una reserva a un estado? (lógica pura)
 *
 * Lo usan "Apartar mesas" (→ RESERVADA) y "Llegó" (→ OCUPADA). Según cómo estén
 * hoy las mesas asignadas, el plan es uno de tres:
 *
 *   - MESA:  una sola mesa suelta              → se cambia esa mesa
 *   - UNION: todas ya están en la MISMA unión  → se cambia la unión
 *   - UNIR:  varias mesas sueltas              → se unen y la unión nace en ese estado
 *
 * Y no se puede si alguna mesa está ocupada, retirada, o si están repartidas
 * (unas unidas con otras mesas y otras sueltas): eso lo arregla una persona,
 * separando o cambiando las mesas de la reserva.
 *
 * Una mesa ya RESERVADA se acepta: se asume que es para esta misma reserva
 * (el estado de una mesa no dice para quién se apartó; el aviso de cruces
 * advierte al crear reservas que comparten mesa).
 */
import type { EstadoMesa } from '@restaurante/shared';

export interface MesaParaPlan {
  id: number;
  apodo: string;
  activa: boolean;
  estado: EstadoMesa;
  unionId: number | null;
}

export type DestinoDeReserva = 'RESERVADA' | 'OCUPADA';

export type PlanDeMesas =
  | { accion: 'MESA'; mesaId: number }
  | { accion: 'UNION'; unionId: number }
  | { accion: 'UNIR'; mesaIds: number[] }
  | { accion: 'IMPOSIBLE'; motivo: string };

/** Desde qué estados se puede llegar a cada destino (subconjunto de la máquina de §2.3). */
const ACEPTA: Record<DestinoDeReserva, readonly EstadoMesa[]> = {
  RESERVADA: ['LIBRE', 'RESERVADA'],
  OCUPADA: ['LIBRE', 'RESERVADA'],
};

export function planearMesas(
  mesas: readonly MesaParaPlan[],
  estadoDeUnion: ReadonlyMap<number, EstadoMesa>,
  destino: DestinoDeReserva,
): PlanDeMesas {
  const retiradas = mesas.filter((m) => !m.activa);
  if (retiradas.length > 0) {
    return {
      accion: 'IMPOSIBLE',
      motivo: `${nombres(retiradas)} ya no ${retiradas.length === 1 ? 'está' : 'están'} en el salón. Cambia las mesas de la reserva.`,
    };
  }

  const uniones = new Set(mesas.map((m) => m.unionId));

  // Todas en la MISMA unión
  if (uniones.size === 1 && mesas[0]!.unionId !== null) {
    const unionId = mesas[0]!.unionId;
    const estado = estadoDeUnion.get(unionId) ?? 'LIBRE';
    if (!ACEPTA[destino].includes(estado)) {
      return { accion: 'IMPOSIBLE', motivo: `Las mesas ${nombres(mesas)} están ocupadas.` };
    }
    return { accion: 'UNION', unionId };
  }

  // Alguna unida (con otras mesas) y el resto no: repartidas
  if (uniones.has(null) === false || uniones.size > 1) {
    const unidas = mesas.filter((m) => m.unionId !== null);
    return {
      accion: 'IMPOSIBLE',
      motivo: `${nombres(unidas)} ${unidas.length === 1 ? 'está unida' : 'están unidas'} con otras mesas. Sepáralas o cambia las mesas de la reserva.`,
    };
  }

  // Todas sueltas
  const ocupadas = mesas.filter((m) => !ACEPTA[destino].includes(m.estado));
  if (ocupadas.length > 0) {
    return {
      accion: 'IMPOSIBLE',
      motivo: `${nombres(ocupadas)} ${ocupadas.length === 1 ? 'está ocupada' : 'están ocupadas'}.`,
    };
  }
  return mesas.length === 1
    ? { accion: 'MESA', mesaId: mesas[0]!.id }
    : { accion: 'UNIR', mesaIds: mesas.map((m) => m.id) };
}

const nombres = (mesas: readonly MesaParaPlan[]) => mesas.map((m) => m.apodo).join(', ');
