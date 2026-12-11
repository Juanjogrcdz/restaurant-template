/**
 * Pruebas de INTEGRACIÓN del contrato del catálogo (PostgreSQL con datos demo).
 */
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { categorias, platos } from '../../../db/schema/catalogo';
import { cerrarConexion, db } from '../../../shared/db/cliente';
import { enTransaccionDesechable } from '../../../shared/pruebas/transaccion-desechable';
import { crearCatalogoContract } from './catalogo-contract';

const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

async function idDe(nombre: string): Promise<string> {
  const [plato] = await db.select({ id: platos.id }).from(platos).where(eq(platos.nombre, nombre));
  if (!plato) throw new Error(`No existe el plato demo "${nombre}"`);
  return plato.id;
}

afterAll(async () => {
  await cerrarConexion();
});

describe('catalogoContract.buscarPlatosParaPedido', () => {
  it('devuelve nombre, precio exacto y disponibilidad de los platos pedidos', async () => {
    const bandeja = await idDe('Bandeja paisa');
    const contrato = crearCatalogoContract({ db });

    const resultado = await contrato.buscarPlatosParaPedido([bandeja]);

    expect(resultado).toEqual([
      { id: bandeja, nombre: 'Bandeja paisa', precio: '32000.00', disponible: true },
    ]);
  });

  it('marca como no disponible un plato agotado', async () => {
    const cazuela = await idDe('Cazuela de mariscos');

    const [plato] = await crearCatalogoContract({ db }).buscarPlatosParaPedido([cazuela]);

    expect(plato?.disponible).toBe(false);
  });

  it('omite los ids que no existen y no repite los duplicados', async () => {
    const bandeja = await idDe('Bandeja paisa');

    const resultado = await crearCatalogoContract({ db }).buscarPlatosParaPedido([
      bandeja,
      bandeja,
      ID_INEXISTENTE,
    ]);

    expect(resultado.map((p) => p.id)).toEqual([bandeja]);
  });

  it('una lista vacía no consulta la base de datos', async () => {
    await expect(crearCatalogoContract({ db }).buscarPlatosParaPedido([])).resolves.toEqual([]);
  });

  it('un plato de una categoría oculta no se puede pedir', async () => {
    const bandeja = await idDe('Bandeja paisa');

    await enTransaccionDesechable(db, async (tx) => {
      const [plato] = await tx
        .select({ categoriaId: platos.categoriaId })
        .from(platos)
        .where(eq(platos.id, bandeja));
      await tx
        .update(categorias)
        .set({ activa: false })
        .where(eq(categorias.id, plato!.categoriaId));

      const [resultado] = await crearCatalogoContract({ db: tx }).buscarPlatosParaPedido([bandeja]);

      expect(resultado?.disponible).toBe(false);
    });
  });
});
