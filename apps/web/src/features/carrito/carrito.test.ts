import { LIMITES_PEDIDO, type MenuPublico } from '@restaurante/shared';
import { describe, expect, it } from 'vitest';
import {
  agregarPlato,
  cambiarCantidad,
  cambiarNotas,
  type Carrito,
  CLAVE_CARRITO,
  guardarCarrito,
  leerCarrito,
  quitarPlato,
  resumirCarrito,
} from './carrito';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

const menu: MenuPublico = {
  etiquetas: [],
  categorias: [
    {
      id: 1,
      nombre: 'Todo',
      platos: [
        { id: A, nombre: 'Arepa', precio: '8000.00', disponible: true },
        { id: B, nombre: 'Chorizo', precio: '12000.00', disponible: false },
      ].map((p) => ({ ...p, descripcion: null, imagenUrl: null, etiquetas: [] })),
    },
  ],
};

describe('operaciones del carrito', () => {
  it('agregar un plato nuevo crea la línea; repetirlo suma uno', () => {
    let carrito: Carrito = [];
    carrito = agregarPlato(carrito, A);
    carrito = agregarPlato(carrito, A);

    expect(carrito).toEqual([{ platoId: A, cantidad: 2 }]);
  });

  it('no modifica el carrito anterior (inmutable: React detecta el cambio)', () => {
    const antes: Carrito = [{ platoId: A, cantidad: 1 }];
    const despues = agregarPlato(antes, A);

    expect(antes).toEqual([{ platoId: A, cantidad: 1 }]);
    expect(despues).not.toBe(antes);
  });

  it('cantidad 0 quita la línea', () => {
    expect(cambiarCantidad([{ platoId: A, cantidad: 3 }], A, 0)).toEqual([]);
  });

  it('respeta los mismos límites que la API', () => {
    const lleno = Array.from({ length: LIMITES_PEDIDO.maxItems }, () => ({
      platoId: crypto.randomUUID(),
      cantidad: 1,
    }));

    expect(agregarPlato(lleno, A)).toHaveLength(LIMITES_PEDIDO.maxItems);
    expect(cambiarCantidad([{ platoId: A, cantidad: 1 }], A, 999)[0]?.cantidad).toBe(
      LIMITES_PEDIDO.maxCantidadPorItem,
    );
  });

  it('quitar y cambiar notas', () => {
    let carrito: Carrito = [
      { platoId: A, cantidad: 1 },
      { platoId: B, cantidad: 1 },
    ];
    carrito = cambiarNotas(carrito, A, 'Sin queso');
    carrito = quitarPlato(carrito, B);

    expect(carrito).toEqual([{ platoId: A, cantidad: 1, notas: 'Sin queso' }]);
    expect(cambiarNotas(carrito, A, '')[0]).not.toHaveProperty('notas', '');
  });
});

describe('resumirCarrito', () => {
  it('toma nombre y precio del menú ACTUAL y calcula el total exacto', () => {
    const resumen = resumirCarrito([{ platoId: A, cantidad: 3 }], menu);

    expect(resumen).toMatchObject({
      total: '24000.00',
      unidades: 3,
      hayNoDisponibles: false,
      lineas: [{ nombre: 'Arepa', precio: '8000.00', subtotal: '24000.00', disponible: true }],
    });
  });

  it('un plato agotado o que ya no existe no suma al total y queda marcado', () => {
    const resumen = resumirCarrito(
      [
        { platoId: A, cantidad: 1 },
        { platoId: B, cantidad: 2 }, // agotado
        { platoId: C, cantidad: 1 }, // ya no está en el menú
      ],
      menu,
    );

    expect(resumen.total).toBe('8000.00');
    expect(resumen.unidades).toBe(1);
    expect(resumen.hayNoDisponibles).toBe(true);
    expect(resumen.lineas.map((l) => l.disponible)).toEqual([true, false, false]);
  });
});

describe('persistencia en localStorage', () => {
  it('ida y vuelta', () => {
    guardarCarrito([{ platoId: A, cantidad: 2, notas: 'Sin queso' }]);

    expect(leerCarrito()).toEqual([{ platoId: A, cantidad: 2, notas: 'Sin queso' }]);
  });

  it('un carrito vacío borra la clave', () => {
    guardarCarrito([{ platoId: A, cantidad: 1 }]);
    guardarCarrito([]);

    expect(localStorage.getItem(CLAVE_CARRITO)).toBeNull();
  });

  it.each([
    ['JSON roto', '{no es json'],
    ['cantidad inválida', JSON.stringify([{ platoId: A, cantidad: -5 }])],
    ['precio inyectado y id inválido', JSON.stringify([{ platoId: 'x', cantidad: 1, precio: 1 }])],
  ])('descarta datos inválidos: %s', (_caso, guardado) => {
    localStorage.setItem(CLAVE_CARRITO, guardado);

    expect(leerCarrito()).toEqual([]);
  });

  it('no rompe la página si el almacenamiento está bloqueado', () => {
    const bloqueado = {
      getItem: () => {
        throw new DOMException('Bloqueado', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('Lleno', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('Bloqueado', 'SecurityError');
      },
    } as unknown as Storage;

    expect(() => guardarCarrito([{ platoId: A, cantidad: 1 }], bloqueado)).not.toThrow();
    expect(leerCarrito(bloqueado)).toEqual([]);
  });
});
