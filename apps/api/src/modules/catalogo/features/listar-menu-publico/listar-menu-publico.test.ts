/**
 * Pruebas de INTEGRACIÓN del slice #3. Usan PostgreSQL con los datos demo.
 * Las que modifican datos lo hacen dentro de una transacción que se deshace.
 */
import { errorApiSchema, menuPublicoSchema } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { categorias, platoEtiquetas, platos } from '../../../../db/schema/catalogo';
import { datosDemo } from '../../../../db/seed/datos-demo';
import { type BaseDeDatos, cerrarConexion, conexionSql, db } from '../../../../shared/db/cliente';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';
import { listarMenuPublico } from './listar-menu-publico';

async function pedirMenu(url = '/api/v1/catalogo', baseDeDatos: BaseDeDatos = db) {
  const app = await construirApp({ db: baseDeDatos });
  try {
    return await app.inject({ method: 'GET', url });
  } finally {
    await app.close();
  }
}

afterAll(async () => {
  await cerrarConexion();
});

describe('GET /api/v1/catalogo', () => {
  it('responde 200 con un cuerpo que cumple el contrato compartido con la web', async () => {
    const respuesta = await pedirMenu();

    expect(respuesta.statusCode).toBe(200);
    const menu = menuPublicoSchema.parse(respuesta.json());
    expect(menu.categorias.flatMap((c) => c.platos)).toHaveLength(datosDemo.platos.length);
    expect(menu.etiquetas).toHaveLength(datosDemo.etiquetas.length);
  });

  it('ordena las categorías por orden visual', async () => {
    const menu = menuPublicoSchema.parse((await pedirMenu()).json());

    expect(menu.categorias.map((c) => c.nombre)).toEqual([
      'Entradas',
      'Platos fuertes',
      'Bebidas',
      'Postres',
    ]);
  });

  it('incluye los platos agotados marcados como no disponibles', async () => {
    const menu = menuPublicoSchema.parse((await pedirMenu()).json());
    const cazuela = menu.categorias
      .flatMap((c) => c.platos)
      .find((p) => p.nombre === 'Cazuela de mariscos');

    expect(cazuela?.disponible).toBe(false);
  });

  it('devuelve el precio como texto decimal exacto, nunca como número', async () => {
    const menu = menuPublicoSchema.parse((await pedirMenu()).json());
    const bandeja = menu.categorias
      .flatMap((c) => c.platos)
      .find((p) => p.nombre === 'Bandeja paisa');

    expect(bandeja?.precio).toBe('32000.00');
  });

  describe('filtro ?etiqueta', () => {
    it('devuelve solo los platos con esa etiqueta', async () => {
      const menu = menuPublicoSchema.parse(
        (await pedirMenu('/api/v1/catalogo?etiqueta=vegetariano')).json(),
      );
      const platosFiltrados = menu.categorias.flatMap((c) => c.platos);
      const esperados = datosDemo.platos.filter((p) => p.etiquetas.includes('vegetariano'));

      expect(platosFiltrados).toHaveLength(esperados.length);
      for (const plato of platosFiltrados) {
        expect(plato.etiquetas.map((e) => e.slug)).toContain('vegetariano');
      }
    });

    it('omite las categorías que se quedan sin platos', async () => {
      const menu = menuPublicoSchema.parse(
        (await pedirMenu('/api/v1/catalogo?etiqueta=picante')).json(),
      );

      // Solo hay platos picantes en "Platos fuertes"
      expect(menu.categorias.map((c) => c.nombre)).toEqual(['Platos fuertes']);
    });

    it('conserva la lista completa de etiquetas para pintar los filtros', async () => {
      const menu = menuPublicoSchema.parse(
        (await pedirMenu('/api/v1/catalogo?etiqueta=picante')).json(),
      );

      expect(menu.etiquetas).toHaveLength(datosDemo.etiquetas.length);
    });

    it('responde 200 con el menú vacío si la etiqueta no existe', async () => {
      const respuesta = await pedirMenu('/api/v1/catalogo?etiqueta=no-existe');

      expect(respuesta.statusCode).toBe(200);
      expect(menuPublicoSchema.parse(respuesta.json()).categorias).toEqual([]);
    });

    it('responde 400 VALIDACION si la etiqueta tiene un formato inválido', async () => {
      const respuesta = await pedirMenu('/api/v1/catalogo?etiqueta=Sin%20Gluten!');

      expect(respuesta.statusCode).toBe(400);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('VALIDACION');
    });
  });

  it('no muestra las categorías desactivadas', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await tx.update(categorias).set({ activa: false }).where(eq(categorias.nombre, 'Bebidas'));

      const menu = menuPublicoSchema.parse((await pedirMenu('/api/v1/catalogo', tx)).json());

      expect(menu.categorias.map((c) => c.nombre)).not.toContain('Bebidas');
    });
  });
});

describe('rendimiento: sin problema N+1', () => {
  it('usa siempre 4 consultas, sin importar cuántos platos haya', async () => {
    let consultas = 0;
    // Una conexión de Drizzle que cuenta cada consulta SQL que ejecuta
    const dbQueCuenta = drizzle(conexionSql, {
      casing: 'snake_case',
      logger: { logQuery: () => void consultas++ },
    });

    await enTransaccionDesechable(dbQueCuenta, async (tx) => {
      consultas = 0;
      await listarMenuPublico(tx, {});
      const conTrecePlatos = consultas;

      // Se agregan 20 platos más, cada uno con una etiqueta
      const [primeraCategoria] = await tx.select().from(categorias).limit(1);
      const nuevos = await tx
        .insert(platos)
        .values(
          Array.from({ length: 20 }, (_, i) => ({
            categoriaId: primeraCategoria!.id,
            nombre: `Plato de prueba ${i}`,
            precioActual: '1000',
          })),
        )
        .returning({ id: platos.id });
      await tx.insert(platoEtiquetas).values(nuevos.map((p) => ({ platoId: p.id, etiquetaId: 1 })));

      consultas = 0;
      const menu = await listarMenuPublico(tx, {});
      const conTreintaYTresPlatos = consultas;

      expect(menu.categorias.flatMap((c) => c.platos)).toHaveLength(33);
      expect(conTrecePlatos).toBe(4);
      expect(conTreintaYTresPlatos).toBe(4);
    });
  });
});
