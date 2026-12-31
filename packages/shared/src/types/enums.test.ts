import { describe, expect, it } from 'vitest';
import {
  ESTADOS_MESA,
  ESTADOS_PEDIDO,
  ESTADOS_RESERVA,
  ROLES_ADMIN,
  TIPOS_ENTREGA,
  TIPOS_UNIDAD,
} from './enums';

describe('enums compartidos', () => {
  it.each([
    ['ESTADOS_PEDIDO', ESTADOS_PEDIDO],
    ['TIPOS_ENTREGA', TIPOS_ENTREGA],
    ['ROLES_ADMIN', ROLES_ADMIN],
    ['ESTADOS_MESA', ESTADOS_MESA],
    ['TIPOS_UNIDAD', TIPOS_UNIDAD],
    ['ESTADOS_RESERVA', ESTADOS_RESERVA],
  ])('%s no tiene valores repetidos', (_nombre, valores) => {
    expect(new Set(valores).size).toBe(valores.length);
  });

  it.each([
    ['ESTADOS_PEDIDO', ESTADOS_PEDIDO],
    ['TIPOS_ENTREGA', TIPOS_ENTREGA],
    ['ROLES_ADMIN', ROLES_ADMIN],
    ['ESTADOS_MESA', ESTADOS_MESA],
    ['TIPOS_UNIDAD', TIPOS_UNIDAD],
    ['ESTADOS_RESERVA', ESTADOS_RESERVA],
  ])('%s usa MAYÚSCULAS_CON_GUION_BAJO (caben en VARCHAR(20))', (_nombre, valores) => {
    for (const valor of valores) {
      expect(valor).toMatch(/^[A-Z_]{1,20}$/);
    }
  });

  it('incluye los valores por defecto que usa la base de datos', () => {
    expect(ESTADOS_PEDIDO).toContain('PENDIENTE_PAGO');
    expect(ROLES_ADMIN).toContain('ADMIN');
    expect(ESTADOS_MESA).toContain('LIBRE');
    expect(ESTADOS_RESERVA).toContain('PENDIENTE');
  });
});
