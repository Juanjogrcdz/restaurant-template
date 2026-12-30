import { describe, expect, it } from 'vitest';
import {
  cambioEstadoMesaSchema,
  cambioEstadoReservaSchema,
  fechaSchema,
  mesaEntradaSchema,
  reservaEntradaSchema,
  unionEntradaSchema,
} from './mesas';

describe('mesaEntradaSchema', () => {
  it('recorta el apodo y activa la mesa por defecto', () => {
    expect(mesaEntradaSchema.parse({ apodo: '  M2 ', capacidad: 4 })).toEqual({
      apodo: 'M2',
      capacidad: 4,
      activa: true,
    });
  });

  it.each([
    ['apodo vacío', { apodo: '   ', capacidad: 4 }],
    ['apodo de 31 caracteres', { apodo: 'x'.repeat(31), capacidad: 4 }],
    ['salto de línea en el apodo', { apodo: 'M2\nM3', capacidad: 4 }],
    ['capacidad 0', { apodo: 'M2', capacidad: 0 }],
    ['capacidad 31', { apodo: 'M2', capacidad: 31 }],
    ['capacidad decimal', { apodo: 'M2', capacidad: 2.5 }],
    ['capacidad como texto', { apodo: 'M2', capacidad: '4' }],
    ['campo desconocido', { apodo: 'M2', capacidad: 4, estado: 'OCUPADA' }],
  ])('rechaza %s', (_caso, entrada) => {
    expect(mesaEntradaSchema.safeParse(entrada).success).toBe(false);
  });

  it('acepta los extremos 1 y 30', () => {
    expect(mesaEntradaSchema.safeParse({ apodo: 'Barra', capacidad: 1 }).success).toBe(true);
    expect(mesaEntradaSchema.safeParse({ apodo: 'Salón', capacidad: 30 }).success).toBe(true);
  });
});

describe('cambioEstadoMesaSchema', () => {
  it('exige un estado distinto del actual', () => {
    expect(cambioEstadoMesaSchema.safeParse({ desde: 'LIBRE', estado: 'LIBRE' }).success).toBe(
      false,
    );
  });

  it('rechaza estados inventados', () => {
    expect(cambioEstadoMesaSchema.safeParse({ desde: 'LIBRE', estado: 'SUCIA' }).success).toBe(
      false,
    );
  });
});

describe('unionEntradaSchema', () => {
  it('pide al menos 2 mesas', () => {
    expect(unionEntradaSchema.safeParse({ mesaIds: [1] }).success).toBe(false);
    expect(unionEntradaSchema.safeParse({ mesaIds: [1, 2] }).success).toBe(true);
  });

  it('rechaza mesas repetidas (M2 + M2 no son 2 mesas)', () => {
    expect(unionEntradaSchema.safeParse({ mesaIds: [2, 2] }).success).toBe(false);
  });

  it('rechaza ids que no caben en un INTEGER de PostgreSQL', () => {
    expect(unionEntradaSchema.safeParse({ mesaIds: [1, 2_147_483_648] }).success).toBe(false);
  });
});

describe('reservaEntradaSchema', () => {
  const valida = {
    nombreCliente: 'Familia Gómez',
    fecha: '2026-12-31',
    hora: '19:30',
    personas: 6,
    mesaIds: [2, 4],
  };

  it('acepta lo mínimo; teléfono y notas vacíos quedan en null', () => {
    expect(reservaEntradaSchema.parse({ ...valida, telefonoContacto: '  ', notas: '' })).toEqual({
      ...valida,
      telefonoContacto: null,
      notas: null,
    });
  });

  it.each([
    ['fecha que no existe', { fecha: '2026-02-30' }],
    ['fecha con otro formato', { fecha: '31/12/2026' }],
    ['hora 24:00', { hora: '24:00' }],
    ['0 personas', { personas: 0 }],
    ['sin mesas', { mesaIds: [] }],
    ['mesas repetidas', { mesaIds: [2, 2] }],
    ['teléfono con letras', { telefonoContacto: 'llamar a Ana' }],
    ['nombre de 1 letra', { nombreCliente: 'A' }],
    ['campo de más', { estado: 'LLEGO' }],
  ])('rechaza %s', (_caso, cambio) => {
    expect(reservaEntradaSchema.safeParse({ ...valida, ...cambio }).success).toBe(false);
  });

  it('acepta el 29 de febrero solo en año bisiesto', () => {
    expect(fechaSchema.safeParse('2028-02-29').success).toBe(true);
    expect(fechaSchema.safeParse('2027-02-29').success).toBe(false);
  });
});

describe('cambioEstadoReservaSchema', () => {
  it('no deja volver a PENDIENTE', () => {
    expect(cambioEstadoReservaSchema.safeParse({ estado: 'PENDIENTE' }).success).toBe(false);
    expect(cambioEstadoReservaSchema.safeParse({ estado: 'LLEGO' }).success).toBe(true);
  });
});
