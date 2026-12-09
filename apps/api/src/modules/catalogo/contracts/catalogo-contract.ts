/**
 * CONTRATO PÚBLICO del módulo catálogo: la "ventanilla" por la que otros
 * módulos (hoy: pedidos) le preguntan por los platos. Es lo ÚNICO del módulo
 * que otros pueden importar (lo verifica ESLint).
 *
 * Devuelve datos simples, nunca filas de la base de datos: si mañana cambia la
 * tabla `platos`, este contrato puede seguir igual y `pedidos` no se entera.
 */
import { eq, inArray } from 'drizzle-orm';
import { categorias, platos } from '../../../db/schema/catalogo';
import type { Dependencias } from '../../../shared/dependencias';

export interface PlatoParaPedido {
  id: string;
  nombre: string;
  /** Precio ACTUAL como texto decimal exacto ("32000.00"). */
  precio: string;
  /** false si está agotado o si su categoría está oculta del menú. */
  disponible: boolean;
}

export interface CatalogoContract {
  /**
   * Datos de los platos pedidos, para validar y congelar el precio.
   * Los ids que no existen simplemente no aparecen en el resultado.
   */
  buscarPlatosParaPedido(ids: readonly string[]): Promise<PlatoParaPedido[]>;
}

export function crearCatalogoContract({ db }: Pick<Dependencias, 'db'>): CatalogoContract {
  return {
    async buscarPlatosParaPedido(ids) {
      if (ids.length === 0) return [];

      const filas = await db
        .select({
          id: platos.id,
          nombre: platos.nombre,
          precio: platos.precioActual,
          platoDisponible: platos.disponible,
          categoriaActiva: categorias.activa,
        })
        .from(platos)
        .innerJoin(categorias, eq(categorias.id, platos.categoriaId))
        .where(inArray(platos.id, [...new Set(ids)]));

      return filas.map(({ platoDisponible, categoriaActiva, ...plato }) => ({
        ...plato,
        // Un plato de una categoría oculta no se ve en el menú: tampoco se puede pedir
        disponible: platoDisponible && categoriaActiva,
      }));
    },
  };
}
