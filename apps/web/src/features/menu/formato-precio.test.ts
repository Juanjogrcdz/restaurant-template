import { describe, expect, it } from 'vitest';
import { formatearPrecio } from './formato-precio';

/** Intl usa espacios especiales (no separables); se normalizan para comparar. */
const normalizar = (texto: string) => texto.replace(/\s/g, ' ');

describe('formatearPrecio', () => {
  it.each([
    ['restaurante en Colombia', '32000.00', 'COP', 'es-CO', '$ 32.000'],
    ['restaurante en EE. UU., con centavos', '9.50', 'USD', 'en-US', '$9.50'],
    ['restaurante en México', '1500.00', 'MXN', 'es-MX', '$1,500'],
    ['restaurante en España', '12.00', 'EUR', 'es-ES', '12 €'],
  ])('%s: %s %s (%s) → %s', (_caso, precio, moneda, formato, esperado) => {
    expect(normalizar(formatearPrecio(precio, moneda, formato))).toBe(esperado);
  });

  it('no depende del idioma del navegador del visitante', () => {
    // jsdom simula un navegador en inglés; el precio sigue el formato del restaurante
    expect(navigator.language).toMatch(/^en/);
    expect(normalizar(formatearPrecio('32000.00', 'COP', 'es-CO'))).toBe('$ 32.000');
  });
});
