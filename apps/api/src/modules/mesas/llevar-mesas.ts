/**
 * Lleva las mesas de una reserva a RESERVADA ("Apartar mesas") o a OCUPADA
 * ("Llegó"), uniéndolas si hace falta. Siempre dentro de una transacción.
 *
 * ORDEN GLOBAL DE BLOQUEO del módulo (ADR-28): primero MESAS (por id) y después
 * UNIONES (por id). Toda operación que bloquee ambas lo hace en este orden:
 * unir, separar, llegó, apartar. Si una bloqueara unión → mesas y otra
 * mesas → unión, podrían quedarse esperándose para siempre (interbloqueo).
 */
import type { UnidadDeServicio } from '@restaurante/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { mesas, uniones } from '../../db/schema/mesas';
import type { BaseDeDatos } from '../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../shared/http/errores';
import { leerUnidades, leerUnion } from './consultas';
import { type DestinoDeReserva, planearMesas } from './domain/plan-de-mesas';

export async function llevarMesas(
  tx: BaseDeDatos,
  mesaIds: readonly number[],
  destino: DestinoDeReserva,
): Promise<UnidadDeServicio> {
  const filas = await tx
    .select({
      id: mesas.id,
      apodo: mesas.apodo,
      activa: mesas.activa,
      estado: mesas.estado,
      unionId: mesas.unionId,
    })
    .from(mesas)
    .where(inArray(mesas.id, [...mesaIds]))
    .orderBy(asc(mesas.id))
    .for('update');

  const idsDeUnion = [...new Set(filas.flatMap((f) => (f.unionId === null ? [] : [f.unionId])))];
  const filasDeUnion =
    idsDeUnion.length === 0
      ? []
      : await tx
          .select({ id: uniones.id, estado: uniones.estado })
          .from(uniones)
          .where(inArray(uniones.id, idsDeUnion))
          .orderBy(asc(uniones.id))
          .for('update');

  const plan = planearMesas(filas, new Map(filasDeUnion.map((u) => [u.id, u.estado])), destino);

  switch (plan.accion) {
    case 'IMPOSIBLE':
      throw new ErrorDeAplicacion(409, 'MESAS_NO_DISPONIBLES', plan.motivo);
    case 'MESA': {
      await tx.update(mesas).set({ estado: destino }).where(eq(mesas.id, plan.mesaId));
      const [unidad] = await leerUnidades(tx, eq(mesas.id, plan.mesaId));
      return unidad!;
    }
    case 'UNION':
      await tx.update(uniones).set({ estado: destino }).where(eq(uniones.id, plan.unionId));
      return (await leerUnion(tx, plan.unionId))!;
    case 'UNIR': {
      const [union] = await tx
        .insert(uniones)
        .values({ estado: destino })
        .returning({ id: uniones.id });
      // Unidas, las mesas guardan LIBRE: el estado es de la unión (ADR-28)
      await tx
        .update(mesas)
        .set({ unionId: union!.id, estado: 'LIBRE' })
        .where(inArray(mesas.id, plan.mesaIds));
      return (await leerUnion(tx, union!.id))!;
    }
  }
}

/**
 * "No llegó" o "Cancelada": las mesas de la reserva que estén RESERVADAS (o su
 * unión) vuelven a LIBRE. Las ocupadas no se tocan (ahí hay otro grupo). La
 * unión se conserva: separarla es otra acción.
 */
export async function liberarMesas(tx: BaseDeDatos, mesaIds: readonly number[]): Promise<void> {
  const filas = await tx
    .select({ id: mesas.id, estado: mesas.estado, unionId: mesas.unionId })
    .from(mesas)
    .where(inArray(mesas.id, [...mesaIds]))
    .orderBy(asc(mesas.id))
    .for('update');

  const sueltas = filas.filter((f) => f.unionId === null && f.estado === 'RESERVADA');
  if (sueltas.length > 0) {
    await tx
      .update(mesas)
      .set({ estado: 'LIBRE' })
      .where(
        inArray(
          mesas.id,
          sueltas.map((f) => f.id),
        ),
      );
  }

  const idsDeUnion = [
    ...new Set(filas.flatMap((f) => (f.unionId === null ? [] : [f.unionId]))),
  ].sort((a, b) => a - b);
  for (const unionId of idsDeUnion) {
    await tx
      .update(uniones)
      .set({ estado: 'LIBRE' })
      .where(and(eq(uniones.id, unionId), eq(uniones.estado, 'RESERVADA')));
  }
}
