/**
 * Lectura del catálogo para el PANEL
 * GET /api/v1/admin/catalogo (ADMIN y OPERADOR)
 *
 * A diferencia del menú público (#3), incluye las categorías ocultas y las
 * vacías: el panel necesita verlas para activarlas o llenarlas. El OPERADOR
 * también la usa, para marcar platos como agotados (#6).
 *
 * Siempre 3 consultas (categorías, etiquetas, platos) + 1 para las etiquetas
 * de los platos, sin importar cuántos haya.
 */
import type { CatalogoAdmin, PlatoAdmin } from '@restaurante/shared';
import { asc } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { categorias, etiquetas } from '../../../../db/schema/catalogo';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { leerPlatosAdmin } from '../../platos-admin';

export async function listarCatalogoAdmin(db: BaseDeDatos): Promise<CatalogoAdmin> {
  const [todasLasCategorias, todasLasEtiquetas, todosLosPlatos] = await Promise.all([
    db
      .select({
        id: categorias.id,
        nombre: categorias.nombre,
        ordenVisual: categorias.ordenVisual,
        activa: categorias.activa,
      })
      .from(categorias)
      .orderBy(asc(categorias.ordenVisual), asc(categorias.id)),
    db
      .select({ nombre: etiquetas.nombre, slug: etiquetas.slug })
      .from(etiquetas)
      .orderBy(asc(etiquetas.nombre)),
    leerPlatosAdmin(db),
  ]);

  const platosPorCategoria = new Map<number, PlatoAdmin[]>();
  for (const plato of todosLosPlatos) {
    platosPorCategoria.set(plato.categoriaId, [
      ...(platosPorCategoria.get(plato.categoriaId) ?? []),
      plato,
    ]);
  }

  return {
    categorias: todasLasCategorias.map((categoria) => ({
      ...categoria,
      platos: platosPorCategoria.get(categoria.id) ?? [],
    })),
    etiquetas: todasLasEtiquetas,
  };
}

export function registrarListarCatalogoAdmin(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  app.get('/api/v1/admin/catalogo', { preHandler: seguridad.exigirSesion }, () =>
    listarCatalogoAdmin(db),
  );
}
