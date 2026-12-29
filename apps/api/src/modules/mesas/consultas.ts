/**
 * Lecturas del salón que comparten varios slices del módulo.
 */
import type { UnidadDeServicio } from '@restaurante/shared';
import { eq, type SQL } from 'drizzle-orm';
import { mesas, uniones } from '../../db/schema/mesas';
import type { BaseDeDatos } from '../../shared/db/cliente';
import { armarUnidades } from './domain/armar-unidades';

/**
 * Las unidades de servicio del salón: mesas activas sueltas y uniones. En UNA
 * consulta (mesas + su unión), así la foto es coherente: nunca mezcla una mesa
 * de antes de unir con una unión de después.
 */
export async function leerUnidades(db: BaseDeDatos, filtro?: SQL): Promise<UnidadDeServicio[]> {
  const filas = await db
    .select({
      id: mesas.id,
      apodo: mesas.apodo,
      capacidad: mesas.capacidad,
      ordenVisual: mesas.ordenVisual,
      estado: mesas.estado,
      unionId: mesas.unionId,
      estadoUnion: uniones.estado,
    })
    .from(mesas)
    .leftJoin(uniones, eq(mesas.unionId, uniones.id))
    .where(filtro ?? eq(mesas.activa, true));
  return armarUnidades(filas);
}

/** La unidad de una unión concreta (después de unir o de cambiar su estado). */
export async function leerUnion(
  db: BaseDeDatos,
  unionId: number,
): Promise<UnidadDeServicio | undefined> {
  const [unidad] = await leerUnidades(db, eq(mesas.unionId, unionId));
  return unidad;
}
