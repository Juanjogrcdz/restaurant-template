import { describe, expect, it } from 'vitest';
import { ESTADOS_MESA } from '../types/enums';
import {
  puedeTransicionarMesa,
  siguientesEstadosMesa,
  TRANSICIONES_MESA,
} from './maquina-de-estados';

describe('máquina de estados de una mesa o unión', () => {
  it('permite exactamente las flechas de la especificación (§2.3)', () => {
    const permitidas = ESTADOS_MESA.flatMap((desde) =>
      ESTADOS_MESA.filter((hacia) => puedeTransicionarMesa(desde, hacia)).map(
        (hacia) => `${desde}→${hacia}`,
      ),
    );
    expect(permitidas.sort()).toEqual(
      [
        'LIBRE→OCUPADA',
        'LIBRE→RESERVADA',
        'OCUPADA→LIBRE',
        'RESERVADA→LIBRE',
        'RESERVADA→OCUPADA',
      ].sort(),
    );
  });

  it('una mesa ocupada no se puede apartar para otra reserva', () => {
    expect(puedeTransicionarMesa('OCUPADA', 'RESERVADA')).toBe(false);
  });

  it('no hay estados finales: de todos se vuelve a LIBRE (directa o indirectamente)', () => {
    for (const estado of ESTADOS_MESA) {
      expect(siguientesEstadosMesa(estado).length).toBeGreaterThan(0);
    }
  });

  it('ningún estado transiciona a sí mismo', () => {
    for (const estado of ESTADOS_MESA) {
      expect(TRANSICIONES_MESA[estado]).not.toContain(estado);
    }
  });
});
