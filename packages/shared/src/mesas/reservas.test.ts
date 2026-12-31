import { describe, expect, it } from 'vitest';
import { ESTADOS_RESERVA } from '../types/enums';
import { puedeTransicionarReserva, TRANSICIONES_RESERVA } from './reservas';

describe('máquina de estados de una reserva', () => {
  it('desde PENDIENTE se puede llegar, no llegar o cancelar', () => {
    expect([...TRANSICIONES_RESERVA.PENDIENTE].sort()).toEqual(['CANCELADA', 'LLEGO', 'NO_LLEGO']);
  });

  it('las tres salidas son finales: una reserva cerrada no se reabre', () => {
    for (const desde of ['LLEGO', 'NO_LLEGO', 'CANCELADA'] as const) {
      for (const hacia of ESTADOS_RESERVA) {
        expect(puedeTransicionarReserva(desde, hacia)).toBe(false);
      }
    }
  });

  it('nada vuelve a PENDIENTE', () => {
    for (const desde of ESTADOS_RESERVA) {
      expect(puedeTransicionarReserva(desde, 'PENDIENTE')).toBe(false);
    }
  });
});
