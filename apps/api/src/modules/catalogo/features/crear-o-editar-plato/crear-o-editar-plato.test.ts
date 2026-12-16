/**
 * Pruebas de INTEGRACIÓN del slice #5 (como ADMIN). Los permisos de cada rol
 * se prueban juntos en catalogo/permisos-admin.test.ts.
 */
import { errorApiSchema, menuPublicoSchema, platoAdminSchema } from '@restaurante/shared';
import { count, eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { categorias, platos } from '../../../../db/schema/catalogo';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { idDePlato } from '../../../../shared/pruebas/datos-de-catalogo';
import { comoUsuario, type Pedir } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

function comoAdmin(prueba: (pedir: Pedir, tx: typeof db) => Promise<void>) {
  return enTransaccionDesechable(db, (tx) =>
    comoUsuario(tx, 'ADMIN', (pedir) => prueba(pedir, tx)),
  );
}

async function idDeCategoria(tx: typeof db, nombre: string) {
  const [fila] = await tx
    .select({ id: categorias.id })
    .from(categorias)
    .where(eq(categorias.nombre, nombre));
  return fila!.id;
}

async function totalDePlatos(tx: typeof db) {
  const [fila] = await tx.select({ total: count() }).from(platos);
  return fila!.total;
}

async function platoEnMenuPublico(pedir: Pedir, nombre: string) {
  const menu = menuPublicoSchema.parse(
    (await pedir({ method: 'GET', url: '/api/v1/catalogo' })).json(),
  );
  return menu.categorias.flatMap((c) => c.platos).find((p) => p.nombre === nombre);
}

describe('POST /api/v1/admin/platos', () => {
  it('crea el plato disponible, con sus etiquetas, y aparece en el menú público', async () => {
    await comoAdmin(async (pedir, tx) => {
      const respuesta = await pedir({
        method: 'POST',
        url: '/api/v1/admin/platos',
        payload: {
          categoriaId: await idDeCategoria(tx, 'Entradas'),
          nombre: 'Arepa de choclo',
          descripcion: 'Con quesito',
          precio: '9500',
          imagenUrl: 'https://res.cloudinary.com/demo/arepa.jpg',
          etiquetas: ['vegetariano', 'recomendado'],
        },
      });

      expect(respuesta.statusCode).toBe(201);
      const creado = platoAdminSchema.parse(respuesta.json());
      expect(creado).toMatchObject({
        nombre: 'Arepa de choclo',
        precio: '9500.00',
        disponible: true,
        etiquetas: ['recomendado', 'vegetariano'],
      });
      expect(await platoEnMenuPublico(pedir, 'Arepa de choclo')).toMatchObject({
        id: creado.id,
        precio: '9500.00',
        disponible: true,
      });
    });
  });

  it('422 CATEGORIA_INVALIDA si la categoría no existe (y no guarda nada)', async () => {
    await comoAdmin(async (pedir, tx) => {
      const antes = await totalDePlatos(tx);

      const respuesta = await pedir({
        method: 'POST',
        url: '/api/v1/admin/platos',
        payload: { categoriaId: 999999, nombre: 'Huérfano', precio: '1000' },
      });

      expect(respuesta.statusCode).toBe(422);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('CATEGORIA_INVALIDA');
      expect(await totalDePlatos(tx)).toBe(antes);
    });
  });

  it('422 ETIQUETA_INEXISTENTE con los slugs desconocidos (y no guarda nada)', async () => {
    await comoAdmin(async (pedir, tx) => {
      const antes = await totalDePlatos(tx);

      const respuesta = await pedir({
        method: 'POST',
        url: '/api/v1/admin/platos',
        payload: {
          categoriaId: await idDeCategoria(tx, 'Entradas'),
          nombre: 'Misterioso',
          precio: '1000',
          etiquetas: ['vegetariano', 'sin-lactosa', 'keto'],
        },
      });

      expect(respuesta.statusCode).toBe(422);
      expect(respuesta.json()).toEqual({
        error: {
          codigo: 'ETIQUETA_INEXISTENTE',
          mensaje: 'No existen estas etiquetas: sin-lactosa, keto.',
          detalles: { slugs: ['sin-lactosa', 'keto'] },
        },
      });
      expect(await totalDePlatos(tx)).toBe(antes);
    });
  });

  it.each([
    ['precio cero', { precio: '0' }],
    ['precio negativo', { precio: '-100' }],
    ['imagen con javascript:', { imagenUrl: 'javascript:alert(1)' }],
    ['nombre vacío', { nombre: '' }],
  ])('400 VALIDACION: %s', async (_caso, cambio) => {
    await comoAdmin(async (pedir, tx) => {
      const respuesta = await pedir({
        method: 'POST',
        url: '/api/v1/admin/platos',
        payload: {
          categoriaId: await idDeCategoria(tx, 'Entradas'),
          nombre: 'Prueba',
          precio: '1000',
          ...cambio,
        },
      });

      expect(respuesta.statusCode).toBe(400);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('VALIDACION');
    });
  });
});

describe('PUT /api/v1/admin/platos/:id', () => {
  it('reemplaza datos y etiquetas, y conserva la disponibilidad', async () => {
    await comoAdmin(async (pedir, tx) => {
      const id = await idDePlato(tx, 'Bandeja paisa');
      await tx.update(platos).set({ disponible: false }).where(eq(platos.id, id));

      const respuesta = await pedir({
        method: 'PUT',
        url: `/api/v1/admin/platos/${id}`,
        payload: {
          categoriaId: await idDeCategoria(tx, 'Platos fuertes'),
          nombre: 'Bandeja paisa especial',
          descripcion: '',
          precio: '38000.50',
          imagenUrl: null,
          etiquetas: ['picante', 'para-compartir'],
        },
      });

      expect(respuesta.statusCode).toBe(200);
      expect(platoAdminSchema.parse(respuesta.json())).toEqual({
        id,
        categoriaId: await idDeCategoria(tx, 'Platos fuertes'),
        nombre: 'Bandeja paisa especial',
        descripcion: null,
        precio: '38000.50',
        imagenUrl: null,
        disponible: false,
        // 'recomendado' (la que tenía) ya no está
        etiquetas: ['para-compartir', 'picante'],
      });
    });
  });

  it('puede mover el plato a otra categoría', async () => {
    await comoAdmin(async (pedir, tx) => {
      const id = await idDePlato(tx, 'Limonada de coco');
      const postres = await idDeCategoria(tx, 'Postres');

      await pedir({
        method: 'PUT',
        url: `/api/v1/admin/platos/${id}`,
        payload: { categoriaId: postres, nombre: 'Limonada de coco', precio: '8000' },
      });

      const menu = menuPublicoSchema.parse(
        (await pedir({ method: 'GET', url: '/api/v1/catalogo' })).json(),
      );
      const enPostres = menu.categorias.find((c) => c.nombre === 'Postres')!.platos;
      expect(enPostres.map((p) => p.nombre)).toContain('Limonada de coco');
    });
  });

  it('si una etiqueta no existe, el plato queda EXACTAMENTE como estaba', async () => {
    await comoAdmin(async (pedir, tx) => {
      const id = await idDePlato(tx, 'Bandeja paisa');
      const antes = (await pedir({ method: 'GET', url: '/api/v1/admin/catalogo' })).body;

      const respuesta = await pedir({
        method: 'PUT',
        url: `/api/v1/admin/platos/${id}`,
        payload: {
          categoriaId: await idDeCategoria(tx, 'Platos fuertes'),
          nombre: 'Cambiado',
          precio: '1',
          etiquetas: ['no-existe'],
        },
      });

      expect(respuesta.statusCode).toBe(422);
      expect((await pedir({ method: 'GET', url: '/api/v1/admin/catalogo' })).body).toBe(antes);
    });
  });

  it('404 PLATO_NO_ENCONTRADO si el id no existe', async () => {
    await comoAdmin(async (pedir, tx) => {
      const respuesta = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/platos/00000000-0000-4000-8000-000000000000',
        payload: { categoriaId: await idDeCategoria(tx, 'Entradas'), nombre: 'X', precio: '1' },
      });

      expect(respuesta.statusCode).toBe(404);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('PLATO_NO_ENCONTRADO');
    });
  });

  it('400 si el id no es un UUID (no llega a PostgreSQL)', async () => {
    await comoAdmin(async (pedir, tx) => {
      const respuesta = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/platos/abc',
        payload: { categoriaId: await idDeCategoria(tx, 'Entradas'), nombre: 'X', precio: '1' },
      });

      expect(respuesta.statusCode).toBe(400);
    });
  });
});
