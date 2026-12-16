import { describe, expect, it } from 'vitest';
import {
  categoriaEntradaSchema,
  imagenUrlSchema,
  ordenCategoriasSchema,
  platoEntradaSchema,
  precioEntradaSchema,
} from './catalogo-admin';

const platoValido = {
  categoriaId: 1,
  nombre: 'Bandeja paisa',
  descripcion: 'Con chicharrón',
  precio: '32000.00',
  imagenUrl: 'https://res.cloudinary.com/demo/bandeja.jpg',
  etiquetas: ['picante'],
};

describe('categoriaEntradaSchema', () => {
  it('recorta el nombre y por defecto la deja activa', () => {
    expect(categoriaEntradaSchema.parse({ nombre: '  Postres ' })).toEqual({
      nombre: 'Postres',
      activa: true,
    });
  });

  it.each([
    ['vacío', ''],
    ['solo espacios', '   '],
    ['más de 80', 'x'.repeat(81)],
    ['con salto de línea', 'Pos\ntres'],
    ['con carácter invisible', 'Pos​tres'],
  ])('rechaza un nombre %s', (_caso, nombre) => {
    expect(categoriaEntradaSchema.safeParse({ nombre }).success).toBe(false);
  });
});

describe('ordenCategoriasSchema', () => {
  it('acepta ids distintos y rechaza repetidos o vacío', () => {
    expect(ordenCategoriasSchema.safeParse({ ids: [3, 1, 2] }).success).toBe(true);
    expect(ordenCategoriasSchema.safeParse({ ids: [1, 1] }).success).toBe(false);
    expect(ordenCategoriasSchema.safeParse({ ids: [] }).success).toBe(false);
  });
});

describe('precioEntradaSchema', () => {
  it.each(['1', '0.01', '32000', '32000.5', '99999999.99', ' 9000.00 '])('acepta %j', (precio) => {
    expect(precioEntradaSchema.safeParse(precio).success).toBe(true);
  });

  it.each([
    ['cero', '0'],
    ['cero con decimales', '0.00'],
    ['negativo', '-5'],
    ['tres decimales', '1.005'],
    ['no cabe en NUMERIC(10,2)', '100000000'],
    ['notación científica', '1e5'],
    ['con separador de miles', '32.000,00'],
    ['vacío', ''],
  ])('rechaza %s', (_caso, precio) => {
    expect(precioEntradaSchema.safeParse(precio).success).toBe(false);
  });
});

describe('imagenUrlSchema', () => {
  it('acepta un enlace https de un dominio', () => {
    expect(imagenUrlSchema.safeParse('https://res.cloudinary.com/demo/a.jpg').success).toBe(true);
  });

  it.each([
    ['http (sin cifrar)', 'http://ejemplo.com/a.jpg'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:image/png;base64,AAAA'],
    ['sin dominio real', 'https://localhost/a.jpg'],
    ['texto cualquiera', 'foto de la bandeja'],
  ])('rechaza %s', (_caso, url) => {
    expect(imagenUrlSchema.safeParse(url).success).toBe(false);
  });
});

describe('platoEntradaSchema', () => {
  it('acepta un plato completo', () => {
    expect(platoEntradaSchema.parse(platoValido)).toEqual(platoValido);
  });

  it('descripción e imagen vacías se guardan como null; etiquetas repetidas se unen', () => {
    expect(
      platoEntradaSchema.parse({
        ...platoValido,
        descripcion: '   ',
        imagenUrl: '',
        etiquetas: ['picante', 'picante', 'vegetariano'],
      }),
    ).toMatchObject({ descripcion: null, imagenUrl: null, etiquetas: ['picante', 'vegetariano'] });
  });

  it('sin descripción ni imagen = null (no hace falta enviarlas)', () => {
    const { descripcion: _d, imagenUrl: _i, ...minimo } = platoValido;
    expect(platoEntradaSchema.parse(minimo)).toMatchObject({ descripcion: null, imagenUrl: null });
  });

  it('sin etiquetas = lista vacía', () => {
    const { etiquetas: _sinEtiquetas, ...sinEtiquetas } = platoValido;
    expect(platoEntradaSchema.parse(sinEtiquetas).etiquetas).toEqual([]);
  });

  it('ignora "disponible": la disponibilidad tiene su propia ruta', () => {
    expect(platoEntradaSchema.parse({ ...platoValido, disponible: false })).not.toHaveProperty(
      'disponible',
    );
  });

  it.each([
    ['precio cero', { precio: '0' }],
    ['precio como número', { precio: 32000 }],
    ['categoría inválida', { categoriaId: 0 }],
    ['descripción de más de 500', { descripcion: 'x'.repeat(501) }],
    ['etiqueta con formato inválido', { etiquetas: ['Sin Gluten'] }],
    ['imagen http', { imagenUrl: 'http://ejemplo.com/a.jpg' }],
  ])('rechaza: %s', (_caso, cambio) => {
    expect(platoEntradaSchema.safeParse({ ...platoValido, ...cambio }).success).toBe(false);
  });
});
