import { describe, expect, it } from 'vitest';
import { aUnidadesMinimas, calcularTotales, deUnidadesMinimas } from './unidades-minimas';

describe('aUnidadesMinimas', () => {
  it.each([
    ['32000.00', 3_200_000],
    ['32000', 3_200_000],
    ['9.5', 950],
    ['9.50', 950],
    ['0.01', 1],
    ['99999999.99', 9_999_999_999],
  ])('"%s" → %i centavos', (monto, esperado) => {
    expect(aUnidadesMinimas(monto)).toBe(esperado);
  });

  it.each(['', 'abc', '-5.00', '1.234', '1,50', '1e3'])('rechaza "%s"', (monto) => {
    expect(() => aUnidadesMinimas(monto)).toThrow('Monto inválido');
  });
});

describe('deUnidadesMinimas', () => {
  it.each([
    [3_200_000, '32000.00'],
    [950, '9.50'],
    [1, '0.01'],
    [0, '0.00'],
  ])('%i centavos → "%s"', (unidades, esperado) => {
    expect(deUnidadesMinimas(unidades)).toBe(esperado);
  });

  it.each([-1, 1.5, Number.NaN])('rechaza %s', (unidades) => {
    expect(() => deUnidadesMinimas(unidades)).toThrow();
  });
});

describe('calcularTotales', () => {
  it('multiplica y suma en enteros: sin errores de punto flotante', () => {
    // Con number decimales: 0.1 * 3 = 0.30000000000000004
    const { total } = calcularTotales([
      { precioUnitario: '0.10', cantidad: 3 },
      { precioUnitario: '0.20', cantidad: 1 },
    ]);

    expect(total).toBe('0.50');
  });

  it('devuelve el subtotal de cada línea y el total', () => {
    const resultado = calcularTotales([
      { precioUnitario: '32000.00', cantidad: 2 },
      { precioUnitario: '9000.00', cantidad: 1 },
    ]);

    expect(resultado).toEqual({
      subtotales: ['64000.00', '9000.00'],
      total: '73000.00',
      totalUnidadesMinimas: 7_300_000,
    });
  });

  it('un carrito vacío suma cero', () => {
    expect(calcularTotales([]).total).toBe('0.00');
  });
});
