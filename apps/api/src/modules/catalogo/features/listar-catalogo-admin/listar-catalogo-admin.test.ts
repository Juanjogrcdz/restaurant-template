/**
 * Pruebas de INTEGRACIÓN de la lectura del catálogo para el panel.
 */
import { catalogoAdminSchema } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { categorias } from '../../../../db/schema/catalogo';
import { datosDemo } from '../../../../db/seed/datos-demo';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { comoUsuario } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

describe('GET /api/v1/admin/catalogo', () => {
  it('el OPERADOR también la ve (la necesita para marcar agotados) y cumple el contrato', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'OPERADOR', async (pedir) => {
        const respuesta = await pedir({ method: 'GET', url: '/api/v1/admin/catalogo' });

        expect(respuesta.statusCode).toBe(200);
        const catalogo = catalogoAdminSchema.parse(respuesta.json());
        expect(catalogo.categorias.flatMap((c) => c.platos)).toHaveLength(datosDemo.platos.length);
        expect(catalogo.etiquetas).toHaveLength(datosDemo.etiquetas.length);
      }),
    );
  });

  it('incluye las categorías OCULTAS y las VACÍAS (el menú público no)', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await tx.update(categorias).set({ activa: false }).where(eq(categorias.nombre, 'Bebidas'));
      await tx.insert(categorias).values({ nombre: 'Sopas', ordenVisual: 9, activa: true });

      await comoUsuario(tx, 'ADMIN', async (pedir) => {
        const catalogo = catalogoAdminSchema.parse(
          (await pedir({ method: 'GET', url: '/api/v1/admin/catalogo' })).json(),
        );

        expect(catalogo.categorias.map((c) => [c.nombre, c.activa, c.platos.length])).toEqual([
          ['Entradas', true, 3],
          ['Platos fuertes', true, 6],
          ['Bebidas', false, 2],
          ['Postres', true, expect.any(Number) as unknown],
          ['Sopas', true, 0],
        ]);
      });
    });
  });

  it('cada plato trae su categoría, su precio exacto y sus etiquetas (slugs) en orden', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'ADMIN', async (pedir) => {
        const catalogo = catalogoAdminSchema.parse(
          (await pedir({ method: 'GET', url: '/api/v1/admin/catalogo' })).json(),
        );
        const entradas = catalogo.categorias.find((c) => c.nombre === 'Entradas')!;
        const patacones = entradas.platos.find((p) => p.nombre === 'Patacones con hogao')!;

        expect(patacones).toMatchObject({
          categoriaId: entradas.id,
          precio: expect.stringMatching(/^\d+\.\d{2}$/) as unknown,
          etiquetas: ['para-compartir', 'sin-gluten', 'vegetariano'],
        });
      }),
    );
  });
});
