import type { EstadoMesa } from '@restaurante/shared';
import { describe, expect, it } from 'vitest';
import { type MesaParaPlan, planearMesas } from './plan-de-mesas';

const mesa = (id: number, parcial: Partial<MesaParaPlan> = {}): MesaParaPlan => ({
  id,
  apodo: `M${id}`,
  activa: true,
  estado: 'LIBRE',
  unionId: null,
  ...parcial,
});
const sinUniones = new Map<number, EstadoMesa>();

describe('planearMesas', () => {
  it('una mesa suelta y libre → se cambia esa mesa', () => {
    expect(planearMesas([mesa(2)], sinUniones, 'OCUPADA')).toEqual({ accion: 'MESA', mesaId: 2 });
  });

  it('varias mesas sueltas → se unen', () => {
    expect(planearMesas([mesa(2), mesa(4)], sinUniones, 'RESERVADA')).toEqual({
      accion: 'UNIR',
      mesaIds: [2, 4],
    });
  });

  it('todas en la misma unión → se cambia la unión', () => {
    const plan = planearMesas(
      [mesa(2, { unionId: 9 }), mesa(4, { unionId: 9 })],
      new Map([[9, 'RESERVADA']]),
      'OCUPADA',
    );
    expect(plan).toEqual({ accion: 'UNION', unionId: 9 });
  });

  it('una mesa ya RESERVADA se acepta (se asume que es para esta reserva)', () => {
    expect(planearMesas([mesa(2, { estado: 'RESERVADA' })], sinUniones, 'OCUPADA')).toEqual({
      accion: 'MESA',
      mesaId: 2,
    });
    expect(planearMesas([mesa(2, { estado: 'RESERVADA' })], sinUniones, 'RESERVADA')).toEqual({
      accion: 'MESA',
      mesaId: 2,
    });
  });

  it.each(['OCUPADA', 'RESERVADA'] as const)('una mesa ocupada no sirve para %s', (destino) => {
    const plan = planearMesas([mesa(2), mesa(4, { estado: 'OCUPADA' })], sinUniones, destino);
    expect(plan).toEqual({ accion: 'IMPOSIBLE', motivo: 'M4 está ocupada.' });
  });

  it('una unión ocupada no sirve', () => {
    const plan = planearMesas(
      [mesa(2, { unionId: 9 }), mesa(4, { unionId: 9 })],
      new Map([[9, 'OCUPADA']]),
      'OCUPADA',
    );
    expect(plan.accion).toBe('IMPOSIBLE');
  });

  it('repartidas (una unida con otra mesa, otra suelta) → imposible, lo decide una persona', () => {
    const plan = planearMesas(
      [mesa(2, { unionId: 9 }), mesa(4)],
      new Map([[9, 'LIBRE']]),
      'OCUPADA',
    );
    expect(plan).toEqual({
      accion: 'IMPOSIBLE',
      motivo: 'M2 está unida con otras mesas. Sepáralas o cambia las mesas de la reserva.',
    });
  });

  it('en dos uniones distintas → imposible', () => {
    const plan = planearMesas(
      [mesa(2, { unionId: 8 }), mesa(4, { unionId: 9 })],
      new Map<number, EstadoMesa>([
        [8, 'LIBRE'],
        [9, 'LIBRE'],
      ]),
      'OCUPADA',
    );
    expect(plan.accion).toBe('IMPOSIBLE');
  });

  it('una mesa retirada del salón → imposible', () => {
    const plan = planearMesas([mesa(2, { activa: false })], sinUniones, 'RESERVADA');
    expect(plan).toEqual({
      accion: 'IMPOSIBLE',
      motivo: 'M2 ya no está en el salón. Cambia las mesas de la reserva.',
    });
  });
});
