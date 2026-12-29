import { describe, expect, it } from 'vitest';
import { armarUnidades, type FilaMesa } from './armar-unidades';

const mesa = (parcial: Partial<FilaMesa> & Pick<FilaMesa, 'id' | 'apodo'>): FilaMesa => ({
  capacidad: 4,
  ordenVisual: parcial.id,
  estado: 'LIBRE',
  unionId: null,
  estadoUnion: null,
  ...parcial,
});

describe('armarUnidades', () => {
  it('una mesa suelta es una unidad con su propio estado', () => {
    expect(armarUnidades([mesa({ id: 1, apodo: 'M1', capacidad: 2, estado: 'OCUPADA' })])).toEqual([
      {
        tipo: 'MESA',
        id: 1,
        nombre: 'M1',
        capacidad: 2,
        estado: 'OCUPADA',
        mesas: [{ id: 1, apodo: 'M1', capacidad: 2 }],
      },
    ]);
  });

  it('M2 (4) + M4 (2) unidas son "M2-M4" con 6 puestos y el estado de la unión', () => {
    const unidades = armarUnidades([
      mesa({ id: 2, apodo: 'M2', capacidad: 4, unionId: 7, estadoUnion: 'RESERVADA' }),
      mesa({ id: 4, apodo: 'M4', capacidad: 2, unionId: 7, estadoUnion: 'RESERVADA' }),
    ]);

    expect(unidades).toEqual([
      {
        tipo: 'UNION',
        id: 7,
        nombre: 'M2-M4',
        capacidad: 6,
        estado: 'RESERVADA',
        mesas: [
          { id: 2, apodo: 'M2', capacidad: 4 },
          { id: 4, apodo: 'M4', capacidad: 2 },
        ],
      },
    ]);
  });

  it('respeta el orden del salón aunque las filas lleguen desordenadas', () => {
    const unidades = armarUnidades([
      mesa({ id: 4, apodo: 'M4', unionId: 9, estadoUnion: 'LIBRE' }),
      mesa({ id: 3, apodo: 'M3' }),
      mesa({ id: 1, apodo: 'M1', unionId: 9, estadoUnion: 'LIBRE' }),
      mesa({ id: 2, apodo: 'M2' }),
    ]);

    // La unión M1-M4 va donde va su primera mesa (M1)
    expect(unidades.map((u) => u.nombre)).toEqual(['M1-M4', 'M2', 'M3']);
  });

  it('con el mismo orden visual desempata por id (orden siempre estable)', () => {
    const unidades = armarUnidades([
      mesa({ id: 9, apodo: 'B', ordenVisual: 0 }),
      mesa({ id: 3, apodo: 'A', ordenVisual: 0 }),
    ]);
    expect(unidades.map((u) => u.id)).toEqual([3, 9]);
  });

  it('la mesa unida ignora su propio estado: manda el de la unión (ADR-28)', () => {
    const [unidad] = armarUnidades([
      mesa({ id: 1, apodo: 'M1', estado: 'LIBRE', unionId: 5, estadoUnion: 'OCUPADA' }),
      mesa({ id: 2, apodo: 'M2', estado: 'LIBRE', unionId: 5, estadoUnion: 'OCUPADA' }),
    ]);
    expect(unidad?.estado).toBe('OCUPADA');
  });

  it('dos uniones distintas no se mezclan', () => {
    const unidades = armarUnidades([
      mesa({ id: 1, apodo: 'M1', unionId: 1, estadoUnion: 'LIBRE' }),
      mesa({ id: 2, apodo: 'M2', unionId: 2, estadoUnion: 'OCUPADA' }),
      mesa({ id: 3, apodo: 'M3', unionId: 1, estadoUnion: 'LIBRE' }),
      mesa({ id: 4, apodo: 'M4', unionId: 2, estadoUnion: 'OCUPADA' }),
    ]);
    expect(unidades.map((u) => [u.nombre, u.estado])).toEqual([
      ['M1-M3', 'LIBRE'],
      ['M2-M4', 'OCUPADA'],
    ]);
  });

  it('un salón vacío no tiene unidades', () => {
    expect(armarUnidades([])).toEqual([]);
  });
});
