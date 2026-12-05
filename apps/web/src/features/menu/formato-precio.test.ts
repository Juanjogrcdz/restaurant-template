import { describe, expect, it } from 'vitest';
import { formatearPrecio } from './formato-precio';

/** Intl usa espacios especiales (no separables); se normalizan para comparar. */
const normalizar = (texto: string) => texto.replace(/\s/g, ' ');

describe('formatearPrecio', () => {
  it.each([
    ['pesos en un navegador colombiano', '32000.00', 'COP', 'es-CO', '$ 32.000'],
    ['pesos en un navegador de EE. UU.', '32000.00', 'COP', 'en-US', '$32,000'],
    ['dólares con centavos', '9.50', 'USD', 'en-US', '$9.50'],
    ['euros en un navegador español', '12.00', 'EUR', 'es-ES', '12 €'],
  ])('%s: %s %s → %s', (_caso, precio, moneda, idioma, esperado) => {
    expect(normalizar(formatearPrecio(precio, moneda, idioma))).toBe(esperado);
  });
});
