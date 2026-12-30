/**
 * Lecturas de reservas que comparten la agenda (#18) y el salón (#15).
 *
 * La fecha y la hora "de pared" (las que se anotaron) las calcula PostgreSQL
 * con la zona horaria del restaurante (ADR-01): el servidor corre en UTC y la
 * tableta puede tener cualquier zona configurada.
 */
import { MARGEN_PASADO_MINUTOS, type Reserva, VENTANA_PROXIMA_MINUTOS } from '@restaurante/shared';
import { asc, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { mesas, reservaMesas, reservas } from '../../db/schema/mesas';
import type { BaseDeDatos } from '../../shared/db/cliente';

const MINUTO_MS = 60_000;

export async function leerReservas(
  db: BaseDeDatos,
  filtro: SQL,
  zonaHoraria: string,
  ahora: Date,
): Promise<Reserva[]> {
  const local = sql`${reservas.fechaHora} at time zone ${zonaHoraria}`;
  const filas = await db
    .select({
      id: reservas.id,
      nombreCliente: reservas.nombreCliente,
      telefonoContacto: reservas.telefonoContacto,
      fecha: sql<string>`to_char(${local}, 'YYYY-MM-DD')`,
      hora: sql<string>`to_char(${local}, 'HH24:MI')`,
      fechaHora: reservas.fechaHora,
      personas: reservas.personas,
      notas: reservas.notas,
      estado: reservas.estado,
    })
    .from(reservas)
    .where(filtro)
    .orderBy(asc(reservas.fechaHora), asc(reservas.creadoEn));
  if (filas.length === 0) return [];

  const asignadas = await db
    .select({
      reservaId: reservaMesas.reservaId,
      id: mesas.id,
      apodo: mesas.apodo,
      capacidad: mesas.capacidad,
    })
    .from(reservaMesas)
    .innerJoin(mesas, eq(reservaMesas.mesaId, mesas.id))
    .where(
      inArray(
        reservaMesas.reservaId,
        filas.map((f) => f.id),
      ),
    )
    .orderBy(asc(mesas.ordenVisual), asc(mesas.id));

  return filas.map((fila) => {
    const faltanMs = fila.fechaHora.getTime() - ahora.getTime();
    return {
      ...fila,
      fechaHora: fila.fechaHora.toISOString(),
      mesas: asignadas
        .filter((m) => m.reservaId === fila.id)
        .map(({ id, apodo, capacidad }) => ({ id, apodo, capacidad })),
      // ADR-29: la agenda resalta las que empiezan en la próxima hora (o
      // empezaron hace poco y el grupo aún no llega)
      esProxima:
        fila.estado === 'PENDIENTE' &&
        faltanMs <= VENTANA_PROXIMA_MINUTOS * MINUTO_MS &&
        faltanMs >= -MARGEN_PASADO_MINUTOS * MINUTO_MS,
    };
  });
}

/** Una reserva por id (o undefined). */
export async function leerReserva(
  db: BaseDeDatos,
  id: string,
  zonaHoraria: string,
  ahora: Date,
): Promise<Reserva | undefined> {
  const [reserva] = await leerReservas(db, eq(reservas.id, id), zonaHoraria, ahora);
  return reserva;
}

/** Condición SQL: "la reserva cae en este día" (medianoche a medianoche, hora del restaurante). */
export function delDia(dia: string, zonaHoraria: string): SQL {
  return sql`${reservas.fechaHora} >= (${dia}::date)::timestamp at time zone ${zonaHoraria}
    and ${reservas.fechaHora} < (${dia}::date + 1)::timestamp at time zone ${zonaHoraria}`;
}

/** "AAAA-MM-DD" de un instante en la zona del restaurante (en-CA escribe así las fechas). */
export function diaLocal(instante: Date, zonaHoraria: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
}
