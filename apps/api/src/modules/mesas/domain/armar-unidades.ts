/**
 * Arma las UNIDADES DE SERVICIO del salón a partir de las mesas (lógica pura,
 * sin base de datos). Una mesa suelta es una unidad; las mesas de una misma
 * unión forman UNA unidad cuyo nombre y capacidad se calculan:
 *
 *   M2 (4) + M4 (2), unidas  →  "M2-M4", capacidad 6, estado de la unión
 *
 * Orden del salón: cada unidad va donde va su PRIMERA mesa (por orden visual y
 * luego por id, para que el orden sea siempre el mismo aunque haya empates).
 */
import type { EstadoMesa, UnidadDeServicio } from '@restaurante/shared';

export interface FilaMesa {
  id: number;
  apodo: string;
  capacidad: number;
  ordenVisual: number;
  /** Estado de la mesa (solo vale si está suelta). */
  estado: EstadoMesa;
  unionId: number | null;
  /** Estado de su unión (null si está suelta). */
  estadoUnion: EstadoMesa | null;
}

const porOrdenDelSalon = (a: FilaMesa, b: FilaMesa) => a.ordenVisual - b.ordenVisual || a.id - b.id;

export function armarUnidades(filas: readonly FilaMesa[]): UnidadDeServicio[] {
  const ordenadas = [...filas].sort(porOrdenDelSalon);
  const unidades: UnidadDeServicio[] = [];
  const unidadDeUnion = new Map<number, UnidadDeServicio>();

  for (const fila of ordenadas) {
    const mesa = { id: fila.id, apodo: fila.apodo, capacidad: fila.capacidad };

    if (fila.unionId === null) {
      unidades.push({
        tipo: 'MESA',
        id: fila.id,
        nombre: fila.apodo,
        capacidad: fila.capacidad,
        estado: fila.estado,
        mesas: [mesa],
      });
      continue;
    }

    const existente = unidadDeUnion.get(fila.unionId);
    if (existente) {
      existente.mesas.push(mesa);
      existente.nombre = `${existente.nombre}-${fila.apodo}`;
      existente.capacidad += fila.capacidad;
      continue;
    }

    const nueva: UnidadDeServicio = {
      tipo: 'UNION',
      id: fila.unionId,
      nombre: fila.apodo,
      capacidad: fila.capacidad,
      // Nunca debería faltar (la fila viene de un JOIN con su unión); si faltara,
      // LIBRE es lo que la mesa guarda mientras está unida (ADR-28)
      estado: fila.estadoUnion ?? 'LIBRE',
      mesas: [mesa],
    };
    unidadDeUnion.set(fila.unionId, nueva);
    unidades.push(nueva);
  }

  return unidades;
}
