/**
 * SLICE #3 — listar-menu-publico
 * GET /api/v1/catalogo?etiqueta=<slug> (público)
 *
 * Devuelve las categorías activas (en orden visual) con sus platos y etiquetas.
 * Los platos agotados SÍ se incluyen (disponible: false) para mostrar la
 * insignia "Agotado". Las categorías sin platos (o sin platos que cumplan el
 * filtro) no se incluyen.
 *
 * RENDIMIENTO: siempre 4 consultas, sin importar cuántos platos haya (se evita
 * el problema N+1). Las piezas se ensamblan en memoria con Maps.
 */
import { type FiltroMenu, filtroMenuSchema, type MenuPublico } from '@restaurante/shared';
import { and, asc, eq, exists, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { categorias, etiquetas, platoEtiquetas, platos } from '../../../../db/schema/catalogo';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import type { Dependencias } from '../../../../shared/dependencias';

/** Condición SQL: "el plato tiene la etiqueta con este slug". */
function tieneEtiqueta(db: BaseDeDatos, slug: string) {
  return exists(
    db
      .select({ uno: sql`1` })
      .from(platoEtiquetas)
      .innerJoin(etiquetas, eq(etiquetas.id, platoEtiquetas.etiquetaId))
      .where(and(eq(platoEtiquetas.platoId, platos.id), eq(etiquetas.slug, slug))),
  );
}

export async function listarMenuPublico(db: BaseDeDatos, filtro: FiltroMenu): Promise<MenuPublico> {
  // Consultas 1 y 2 (en paralelo): categorías activas y todas las etiquetas
  const [categoriasActivas, todasLasEtiquetas] = await Promise.all([
    db
      .select({ id: categorias.id, nombre: categorias.nombre })
      .from(categorias)
      .where(eq(categorias.activa, true))
      .orderBy(asc(categorias.ordenVisual), asc(categorias.id)),
    db
      .select({ nombre: etiquetas.nombre, slug: etiquetas.slug })
      .from(etiquetas)
      .orderBy(asc(etiquetas.nombre)),
  ]);

  if (categoriasActivas.length === 0) {
    return { categorias: [], etiquetas: todasLasEtiquetas };
  }

  // Consulta 3: los platos de esas categorías (con el filtro, si lo hay)
  const filasPlatos = await db
    .select({
      id: platos.id,
      categoriaId: platos.categoriaId,
      nombre: platos.nombre,
      descripcion: platos.descripcion,
      precio: platos.precioActual,
      imagenUrl: platos.imagenUrl,
      disponible: platos.disponible,
    })
    .from(platos)
    .where(
      and(
        inArray(
          platos.categoriaId,
          categoriasActivas.map((categoria) => categoria.id),
        ),
        filtro.etiqueta ? tieneEtiqueta(db, filtro.etiqueta) : undefined,
      ),
    )
    .orderBy(asc(platos.nombre));

  // Consulta 4: las etiquetas de TODOS esos platos de una sola vez
  const filasEtiquetas =
    filasPlatos.length === 0
      ? []
      : await db
          .select({
            platoId: platoEtiquetas.platoId,
            nombre: etiquetas.nombre,
            slug: etiquetas.slug,
          })
          .from(platoEtiquetas)
          .innerJoin(etiquetas, eq(etiquetas.id, platoEtiquetas.etiquetaId))
          .where(
            inArray(
              platoEtiquetas.platoId,
              filasPlatos.map((plato) => plato.id),
            ),
          )
          .orderBy(asc(etiquetas.nombre));

  // Ensamblaje en memoria: Map platoId → etiquetas, Map categoriaId → platos
  const etiquetasPorPlato = new Map<string, MenuPublico['etiquetas']>();
  for (const { platoId, nombre, slug } of filasEtiquetas) {
    const lista = etiquetasPorPlato.get(platoId) ?? [];
    lista.push({ nombre, slug });
    etiquetasPorPlato.set(platoId, lista);
  }

  const platosPorCategoria = new Map<number, MenuPublico['categorias'][number]['platos']>();
  for (const { categoriaId, ...plato } of filasPlatos) {
    const lista = platosPorCategoria.get(categoriaId) ?? [];
    lista.push({ ...plato, etiquetas: etiquetasPorPlato.get(plato.id) ?? [] });
    platosPorCategoria.set(categoriaId, lista);
  }

  return {
    categorias: categoriasActivas
      .map((categoria) => ({ ...categoria, platos: platosPorCategoria.get(categoria.id) ?? [] }))
      .filter((categoria) => categoria.platos.length > 0),
    etiquetas: todasLasEtiquetas,
  };
}

export function registrarListarMenuPublico(app: FastifyInstance, { db }: Dependencias): void {
  app.get('/api/v1/catalogo', (request) => {
    // Si ?etiqueta no tiene un formato válido, Zod lanza un error y el manejador
    // central responde 400 VALIDACION
    const filtro = filtroMenuSchema.parse(request.query);
    return listarMenuPublico(db, filtro);
  });
}
