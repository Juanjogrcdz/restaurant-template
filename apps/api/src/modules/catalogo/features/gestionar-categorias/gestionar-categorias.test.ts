/**
 * Pruebas de INTEGRACIÓN del slice #4 (como ADMIN). Los permisos de cada rol
 * se prueban juntos en catalogo/permisos-admin.test.ts.
 */
import { categoriaAdminSchema, errorApiSchema, menuPublicoSchema } from '@restaurante/shared';
import { asc } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { categorias } from '../../../../db/schema/catalogo';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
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

async function menuPublico(pedir: Pedir) {
  return menuPublicoSchema.parse((await pedir({ method: 'GET', url: '/api/v1/catalogo' })).json());
}

async function idsEnOrden(tx: typeof db) {
  const filas = await tx
    .select({ id: categorias.id, nombre: categorias.nombre })
    .from(categorias)
    .orderBy(asc(categorias.ordenVisual), asc(categorias.id));
  return filas;
}

describe('POST /api/v1/admin/categorias', () => {
  it('crea la categoría al final del orden y responde 201', async () => {
    await comoAdmin(async (pedir, tx) => {
      const respuesta = await pedir({
        method: 'POST',
        url: '/api/v1/admin/categorias',
        payload: { nombre: '  Sopas ' },
      });

      expect(respuesta.statusCode).toBe(201);
      const creada = categoriaAdminSchema.parse(respuesta.json());
      expect(creada).toMatchObject({ nombre: 'Sopas', activa: true, ordenVisual: 5 });
      expect((await idsEnOrden(tx)).at(-1)?.nombre).toBe('Sopas');
    });
  });

  it('una categoría nueva (vacía) todavía no aparece en el menú público', async () => {
    await comoAdmin(async (pedir) => {
      await pedir({
        method: 'POST',
        url: '/api/v1/admin/categorias',
        payload: { nombre: 'Sopas' },
      });

      const menu = await menuPublico(pedir);
      expect(menu.categorias.map((c) => c.nombre)).not.toContain('Sopas');
    });
  });

  it('rechaza un nombre vacío con 400 VALIDACION', async () => {
    await comoAdmin(async (pedir) => {
      const respuesta = await pedir({
        method: 'POST',
        url: '/api/v1/admin/categorias',
        payload: { nombre: '   ' },
      });

      expect(respuesta.statusCode).toBe(400);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('VALIDACION');
    });
  });
});

describe('PUT /api/v1/admin/categorias/:id', () => {
  it('renombra y oculta: la categoría y sus platos desaparecen del menú público', async () => {
    await comoAdmin(async (pedir, tx) => {
      const bebidas = (await idsEnOrden(tx)).find((c) => c.nombre === 'Bebidas')!;

      const respuesta = await pedir({
        method: 'PUT',
        url: `/api/v1/admin/categorias/${bebidas.id}`,
        payload: { nombre: 'Bebidas frías', activa: false },
      });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        id: bebidas.id,
        nombre: 'Bebidas frías',
        ordenVisual: 3,
        activa: false,
      });
      const menu = await menuPublico(pedir);
      expect(menu.categorias.map((c) => c.nombre)).toEqual([
        'Entradas',
        'Platos fuertes',
        'Postres',
      ]);
    });
  });

  it('volver a activarla la trae de vuelta', async () => {
    await comoAdmin(async (pedir, tx) => {
      const postres = (await idsEnOrden(tx)).find((c) => c.nombre === 'Postres')!;
      const url = `/api/v1/admin/categorias/${postres.id}`;

      await pedir({ method: 'PUT', url, payload: { nombre: 'Postres', activa: false } });
      await pedir({ method: 'PUT', url, payload: { nombre: 'Postres', activa: true } });

      expect((await menuPublico(pedir)).categorias.map((c) => c.nombre)).toContain('Postres');
    });
  });

  it('404 CATEGORIA_NO_ENCONTRADA si el id no existe', async () => {
    await comoAdmin(async (pedir) => {
      const respuesta = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/categorias/999999',
        payload: { nombre: 'Fantasma', activa: true },
      });

      expect(respuesta.statusCode).toBe(404);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('CATEGORIA_NO_ENCONTRADA');
    });
  });

  it.each(['abc', '0', '-1', '1.5', '99999999999'])(
    'id mal formado (%s) → 400, sin llegar a la base de datos',
    async (id) => {
      await comoAdmin(async (pedir) => {
        const respuesta = await pedir({
          method: 'PUT',
          url: `/api/v1/admin/categorias/${id}`,
          payload: { nombre: 'X', activa: true },
        });

        expect(respuesta.statusCode).toBe(400);
      });
    },
  );
});

describe('PUT /api/v1/admin/categorias/orden', () => {
  it('reordena todas las categorías y el menú público respeta el nuevo orden', async () => {
    await comoAdmin(async (pedir, tx) => {
      const actuales = await idsEnOrden(tx);
      const invertido = actuales.map((c) => c.id).reverse();

      const respuesta = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/categorias/orden',
        payload: { ids: invertido },
      });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json<{ id: number }[]>().map((c) => c.id)).toEqual(invertido);
      expect((await menuPublico(pedir)).categorias.map((c) => c.nombre)).toEqual([
        'Postres',
        'Bebidas',
        'Platos fuertes',
        'Entradas',
      ]);
    });
  });

  it.each([
    ['falta una categoría', (ids: number[]) => ids.slice(1)],
    ['sobra un id inexistente', (ids: number[]) => [...ids, 999999]],
    ['cambia una por un id inexistente', (ids: number[]) => [...ids.slice(1), 999999]],
  ])('422 ORDEN_INCOMPLETO si %s, y el orden no cambia', async (_caso, alterar) => {
    await comoAdmin(async (pedir, tx) => {
      const antes = await idsEnOrden(tx);

      const respuesta = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/categorias/orden',
        payload: { ids: alterar(antes.map((c) => c.id).reverse()) },
      });

      expect(respuesta.statusCode).toBe(422);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('ORDEN_INCOMPLETO');
      expect(await idsEnOrden(tx)).toEqual(antes);
    });
  });
});
