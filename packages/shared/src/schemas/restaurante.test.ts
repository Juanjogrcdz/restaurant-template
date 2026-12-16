import { describe, expect, it } from 'vitest';
import {
  formatoRegionalSchema,
  horariosEntradaSchema,
  monedaSchema,
  telefonoWhatsappSchema,
  zonaHorariaSchema,
} from './restaurante';

describe('formatoRegionalSchema', () => {
  it.each(['es-CO', 'en-US', 'es-MX', 'es-419', 'pt-BR', 'es'])('acepta "%s"', (valor) => {
    expect(formatoRegionalSchema.safeParse(valor).success).toBe(true);
  });

  it.each(['Colombia', 'es_CO', '', 'español'])('rechaza "%s"', (valor) => {
    expect(formatoRegionalSchema.safeParse(valor).success).toBe(false);
  });
});

describe('telefonoWhatsappSchema', () => {
  it.each([
    ['+57 300 123 4567', '573001234567'],
    ['+57 (300) 123-4567', '573001234567'],
    ['57.300.123.4567', '573001234567'],
    ['573001234567', '573001234567'],
  ])('normaliza "%s" → %s', (entrada, esperado) => {
    expect(telefonoWhatsappSchema.parse(entrada)).toBe(esperado);
  });

  it.each(['300 12', '1'.repeat(16), '57300ABC4567', ''])('rechaza "%s"', (valor) => {
    expect(telefonoWhatsappSchema.safeParse(valor).success).toBe(false);
  });
});

describe('zonaHorariaSchema', () => {
  it.each([
    ['America/Bogota', 'America/Bogota'],
    ['america/bogota', 'America/Bogota'],
    ['UTC', 'UTC'],
    ['Europe/Madrid', 'Europe/Madrid'],
  ])('acepta "%s" y guarda "%s"', (entrada, esperado) => {
    expect(zonaHorariaSchema.parse(entrada)).toBe(esperado);
  });

  it.each(['Marte/Base', '+05:00', '-0500', '', 'America/Bogota; DROP'])(
    'rechaza "%s"',
    (valor) => {
      expect(zonaHorariaSchema.safeParse(valor).success).toBe(false);
    },
  );
});

describe('monedaSchema', () => {
  it('acepta códigos ISO 4217 conocidos (y los pasa a mayúsculas)', () => {
    expect(monedaSchema.parse('cop')).toBe('COP');
    expect(monedaSchema.parse('USD')).toBe('USD');
  });

  it.each(['XYZ', 'PESOS', 'US', ''])('rechaza "%s"', (valor) => {
    expect(monedaSchema.safeParse(valor).success).toBe(false);
  });
});

describe('horariosEntradaSchema', () => {
  const semana = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
    diaSemana,
    horaApertura: '11:00',
    horaCierre: '22:00',
    cerrado: false,
  }));

  it('ordena los días de domingo a sábado', () => {
    expect(horariosEntradaSchema.parse(semana.toReversed()).map((t) => t.diaSemana)).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ]);
  });

  it('rechaza menos de 7 días o un día repetido', () => {
    expect(horariosEntradaSchema.safeParse(semana.slice(1)).success).toBe(false);
    expect(
      horariosEntradaSchema.safeParse([...semana.slice(1), { ...semana[1]!, diaSemana: 1 }])
        .success,
    ).toBe(false);
  });
});
