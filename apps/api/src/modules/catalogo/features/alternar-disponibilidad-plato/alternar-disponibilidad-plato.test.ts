/**
 * Pruebas de INTEGRACIÓN del slice #6. Se prueban como OPERADOR: es quien más
 * lo usa (la cocina avisa "se acabó"). Los permisos de cada rol están en
 * catalogo/permisos-admin.test.ts.
 */
import { errorApiSchema, menuPublicoSchema } from '@restaurante/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { idDePlato } from '../../../../shared/pruebas/datos-de-catalogo';
import { comoUsuario, type Pedir } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';
import { crearCatalogoContract } from '../../contracts/catalogo-contract';

afterAll(async () => {
  await cerrarConexion();
});

function comoOperador(prueba: (pedir: Pedir, tx: typeof db) => Promise<void>) {
  return enTransaccionDesechable(db, (tx) =>
    comoUsuario(tx, 'OPERADOR', (pedir) => prueba(pedir, tx)),
  );
}

function marcar(pedir: Pedir, id: string, disponible: unknown) {
  return pedir({
    method: 'PATCH',
    url: `/api/v1/admin/platos/${id}/disponibilidad`,
    payload: { disponible },
  });
}

describe('PATCH /api/v1/admin/platos/:id/disponibilidad', () => {
  it('marca un plato como agotado: el menú muestra la insignia y no se puede pedir', async () => {
    await comoOperador(async (pedir, tx) => {
      const id = await idDePlato(tx, 'Ajiaco santafereño');

      const respuesta = await marcar(pedir, id, false);

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({ id, disponible: false });

      const menu = menuPublicoSchema.parse(
        (await pedir({ method: 'GET', url: '/api/v1/catalogo' })).json(),
      );
      const ajiaco = menu.categorias.flatMap((c) => c.platos).find((p) => p.id === id);
      expect(ajiaco?.disponible).toBe(false);

      // Lo que consulta crear-pedido antes de aceptar un pedido
      const [paraPedido] = await crearCatalogoContract({ db: tx }).buscarPlatosParaPedido([id]);
      expect(paraPedido?.disponible).toBe(false);
    });
  });

  it('es idempotente: marcar dos veces "agotado" deja el plato agotado (no lo invierte)', async () => {
    await comoOperador(async (pedir, tx) => {
      const id = await idDePlato(tx, 'Ajiaco santafereño');

      await marcar(pedir, id, false);
      const segunda = await marcar(pedir, id, false);

      expect(segunda.json()).toEqual({ id, disponible: false });
    });
  });

  it('volver a marcarlo disponible lo habilita de nuevo', async () => {
    await comoOperador(async (pedir, tx) => {
      const id = await idDePlato(tx, 'Ajiaco santafereño');

      await marcar(pedir, id, false);
      const respuesta = await marcar(pedir, id, true);

      expect(respuesta.json()).toEqual({ id, disponible: true });
      const [paraPedido] = await crearCatalogoContract({ db: tx }).buscarPlatosParaPedido([id]);
      expect(paraPedido?.disponible).toBe(true);
    });
  });

  it.each([
    ['texto en vez de booleano', 'no'],
    ['número', 0],
    ['sin valor', undefined],
  ])('400 VALIDACION: %s', async (_caso, valor) => {
    await comoOperador(async (pedir, tx) => {
      const respuesta = await marcar(pedir, await idDePlato(tx, 'Ajiaco santafereño'), valor);

      expect(respuesta.statusCode).toBe(400);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('VALIDACION');
    });
  });

  it('404 PLATO_NO_ENCONTRADO si el plato no existe; 400 si el id no es un UUID', async () => {
    await comoOperador(async (pedir) => {
      const noExiste = await marcar(pedir, '00000000-0000-4000-8000-000000000000', false);
      const malFormado = await marcar(pedir, 'abc', false);

      expect(noExiste.statusCode).toBe(404);
      expect(errorApiSchema.parse(noExiste.json()).error.codigo).toBe('PLATO_NO_ENCONTRADO');
      expect(malFormado.statusCode).toBe(400);
    });
  });
});
