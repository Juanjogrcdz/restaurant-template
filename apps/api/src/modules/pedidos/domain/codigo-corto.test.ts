import { codigoCortoSchema } from '@restaurante/shared';
import { describe, expect, it } from 'vitest';
import { ALFABETO_CODIGO, generarCodigoCorto } from './codigo-corto';

describe('generarCodigoCorto', () => {
  it('produce el formato PED-XXXXX que aceptan el contrato y la base de datos', () => {
    for (let i = 0; i < 1000; i++) {
      const codigo = generarCodigoCorto();
      // El MISMO esquema que valida la consulta pública
      expect(codigoCortoSchema.parse(codigo)).toBe(codigo);
    }
  });

  it('el alfabeto no tiene caracteres ambiguos ni repetidos', () => {
    expect(ALFABETO_CODIGO).toHaveLength(31);
    expect(new Set(ALFABETO_CODIGO).size).toBe(31);
    expect(ALFABETO_CODIGO).not.toMatch(/[IL1O0]/);
  });

  it('usa cada posición del alfabeto (extremos incluidos)', () => {
    // Generador controlado: primero el índice 0, luego el último
    const indices = [0, 30, 0, 30, 15];
    const codigo = generarCodigoCorto(() => indices.shift()!);

    expect(codigo).toBe('PED-A9A9S');
  });

  it('en muchos códigos aparecen todos los símbolos (no hay sesgo grosero)', () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      for (const simbolo of generarCodigoCorto().slice(4)) vistos.add(simbolo);
    }

    expect(vistos.size).toBe(31);
  });
});
