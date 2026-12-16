/**
 * Lectura de platos "como los ve el panel" (con sus etiquetas). La comparten la
 * lectura completa del catálogo y las respuestas de crear/editar plato, para
 * que el panel reciba siempre la misma forma.
 *
 * Privado del módulo catálogo: no es un contrato.
 */
import type { PlatoAdmin } from '@restaurante/shared';
import { asc, eq, inArray, type SQL } from 'drizzle-orm';
import { etiquetas, platoEtiquetas, platos } from '../../db/schema/catalogo';
import type { BaseDeDatos } from '../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../shared/http/errores';

/** Platos que cumplen `condicion` (todos si no hay), con etiquetas. 2 consultas. */
export async function leerPlatosAdmin(db: BaseDeDatos, condicion?: SQL): Promise<PlatoAdmin[]> {
  const filas = await db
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
    .where(condicion)
    .orderBy(asc(platos.nombre), asc(platos.id));

  if (filas.length === 0) return [];

  const filasEtiquetas = await db
    .select({ platoId: platoEtiquetas.platoId, slug: etiquetas.slug })
    .from(platoEtiquetas)
    .innerJoin(etiquetas, eq(etiquetas.id, platoEtiquetas.etiquetaId))
    .where(
      inArray(
        platoEtiquetas.platoId,
        filas.map((fila) => fila.id),
      ),
    )
    .orderBy(asc(etiquetas.slug));

  const etiquetasPorPlato = new Map<string, string[]>();
  for (const { platoId, slug } of filasEtiquetas) {
    etiquetasPorPlato.set(platoId, [...(etiquetasPorPlato.get(platoId) ?? []), slug]);
  }

  return filas.map((fila) => ({ ...fila, etiquetas: etiquetasPorPlato.get(fila.id) ?? [] }));
}

/** Un solo plato por id, o 404 si no existe. */
export async function leerPlatoAdmin(db: BaseDeDatos, id: string): Promise<PlatoAdmin> {
  const [plato] = await leerPlatosAdmin(db, eq(platos.id, id));
  if (!plato) throw platoNoEncontrado();
  return plato;
}

export const platoNoEncontrado = () =>
  new ErrorDeAplicacion(404, 'PLATO_NO_ENCONTRADO', 'El plato no existe.');
