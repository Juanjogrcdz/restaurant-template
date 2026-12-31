/**
 * SLICE #18 — gestionar-reservas (ADMIN y OPERADOR)
 *   GET   /api/v1/admin/reservas?dia=AAAA-MM-DD   agenda del día (sin día: hoy)
 *   POST  /api/v1/admin/reservas                 anotar una reserva
 *   PUT   /api/v1/admin/reservas/:id             corregirla (solo PENDIENTE)
 *   PATCH /api/v1/admin/reservas/:id/estado      Llegó / No llegó / Cancelada
 *   POST  /api/v1/admin/reservas/:id/apartar     "Apartar mesas": a RESERVADA
 *
 * Reglas (docs/ESPECIFICACION_APP.md §2.5):
 *   - AVISOS, NO BLOQUEOS: si las personas superan los puestos o dos reservas
 *     comparten mesa con menos de 2 horas de diferencia, se guarda igual y se
 *     responde con `advertencias`. A veces se agrega una silla.
 *   - "Llegó" ocupa las mesas (uniéndolas si son varias) EN LA MISMA
 *     transacción que cierra la reserva: o pasan las dos cosas, o ninguna.
 *   - Nada cambia solo con la hora (ADR-29): apartar es un botón.
 *
 * Datos personales (Ley 1581): nombre y teléfono solo los ve el personal con
 * sesión; los logs nunca registran la query de la URL (ADR-21).
 */
import {
  type Advertencia,
  type Agenda,
  agendaParametrosSchema,
  cambioEstadoReservaSchema,
  MARGEN_PASADO_MINUTOS,
  type Reserva,
  type ReservaEntrada,
  reservaEntradaSchema,
  type ReservaGuardada,
  type UnidadDeServicio,
  VENTANA_CRUCE_MINUTOS,
} from '@restaurante/shared';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { mesas, reservaMesas, reservas } from '../../../../db/schema/mesas';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { enTransaccion } from '../../../../shared/db/transaccion';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { RestauranteContract } from '../../../restaurante/contracts/restaurante-contract';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { delDia, diaLocal, leerReserva, leerReservas } from '../../consultas-reservas';
import { mesaNoEncontrada } from '../../errores';
import { liberarMesas, llevarMesas } from '../../llevar-mesas';

const parametroIdReservaSchema = z.object({ id: z.uuid() });
const MINUTO_MS = 60_000;

/** Lo que el slice necesita del mundo: la base de datos, la hora y el restaurante. */
export interface ContextoDeReservas {
  db: BaseDeDatos;
  reloj: () => Date;
  restaurante: RestauranteContract;
}

const reservaNoEncontrada = () =>
  new ErrorDeAplicacion(404, 'RESERVA_NO_ENCONTRADA', 'Esa reserva no existe.');

const NOMBRE_DE_ESTADO = { LLEGO: 'llegó', NO_LLEGO: 'no llegó', CANCELADA: 'cancelada' } as const;

const reservaCerrada = (estado: keyof typeof NOMBRE_DE_ESTADO) =>
  new ErrorDeAplicacion(
    409,
    'RESERVA_CERRADA',
    `Esta reserva ya está cerrada (${NOMBRE_DE_ESTADO[estado]}): no se puede cambiar.`,
    { estadoActual: estado },
  );

// ─── Ayudantes ──────────────────────────────────────────────────────────────

/**
 * Convierte "2026-12-31" + "19:30" en el instante exacto, con la zona horaria
 * del restaurante. Lo hace PostgreSQL, que conoce todas las reglas de horario
 * de verano del mundo.
 */
async function instanteLocal(db: BaseDeDatos, fecha: string, hora: string, zona: string) {
  const [fila] = await db.execute<{ segundos: number }>(
    sql`select extract(epoch from (${fecha} || ' ' || ${hora})::timestamp at time zone ${zona})::float8 as segundos`,
  );
  return new Date(fila!.segundos * 1000);
}

function exigirQueNoSeaPasado(instante: Date, ahora: Date) {
  if (instante.getTime() < ahora.getTime() - MARGEN_PASADO_MINUTOS * MINUTO_MS) {
    throw new ErrorDeAplicacion(
      422,
      'RESERVA_EN_EL_PASADO',
      'Esa fecha y hora ya pasaron. Revisa el día y la hora de la reserva.',
      { campo: 'fecha' },
    );
  }
}

/** Todas las mesas existen y están activas (si no, 404, como al unir). */
async function exigirMesasActivas(tx: BaseDeDatos, mesaIds: number[]) {
  const encontradas = await tx
    .select({ id: mesas.id })
    .from(mesas)
    .where(and(inArray(mesas.id, mesaIds), eq(mesas.activa, true)));
  if (encontradas.length !== mesaIds.length) throw mesaNoEncontrada();
}

async function asignarMesas(tx: BaseDeDatos, reservaId: string, mesaIds: number[]) {
  await tx.delete(reservaMesas).where(eq(reservaMesas.reservaId, reservaId));
  await tx.insert(reservaMesas).values(mesaIds.map((mesaId) => ({ reservaId, mesaId })));
}

/** Avisos que no bloquean (§2.5). */
async function calcularAdvertencias(
  tx: BaseDeDatos,
  reserva: Reserva,
  zona: string,
): Promise<Advertencia[]> {
  const advertencias: Advertencia[] = [];

  const puestos = reserva.mesas.reduce((suma, m) => suma + m.capacidad, 0);
  if (reserva.personas > puestos) {
    advertencias.push({
      codigo: 'CAPACIDAD_INSUFICIENTE',
      mensaje: `Vienen ${reserva.personas} personas y las mesas asignadas tienen ${puestos} puestos.`,
    });
  }

  const cruces = await tx
    .selectDistinct({
      apodo: mesas.apodo,
      nombreCliente: reservas.nombreCliente,
      hora: sql<string>`to_char(${reservas.fechaHora} at time zone ${zona}, 'HH24:MI')`,
    })
    .from(reservaMesas)
    .innerJoin(reservas, eq(reservaMesas.reservaId, reservas.id))
    .innerJoin(mesas, eq(reservaMesas.mesaId, mesas.id))
    .where(
      and(
        inArray(
          reservaMesas.mesaId,
          reserva.mesas.map((m) => m.id),
        ),
        ne(reservas.id, reserva.id),
        eq(reservas.estado, 'PENDIENTE'),
        sql`abs(extract(epoch from ${reservas.fechaHora} - ${reserva.fechaHora}::timestamptz)) < ${VENTANA_CRUCE_MINUTOS * 60}`,
      ),
    )
    .orderBy(asc(mesas.apodo));
  for (const cruce of cruces) {
    advertencias.push({
      codigo: 'CRUCE_DE_RESERVAS',
      mensaje: `${cruce.apodo} también está reservada para ${cruce.nombreCliente} a las ${cruce.hora}.`,
    });
  }

  return advertencias;
}

// ─── Casos de uso ───────────────────────────────────────────────────────────

export async function verAgenda(ctx: ContextoDeReservas, parametros: unknown): Promise<Agenda> {
  const { dia: pedido } = agendaParametrosSchema.parse(parametros);
  const [zona, ahora] = [await ctx.restaurante.obtenerZonaHoraria(), ctx.reloj()];
  const dia = pedido ?? diaLocal(ahora, zona);
  return { dia, reservas: await leerReservas(ctx.db, delDia(dia, zona), zona, ahora) };
}

export async function crearReserva(
  ctx: ContextoDeReservas,
  idUsuario: string,
  entrada: ReservaEntrada,
): Promise<ReservaGuardada> {
  const datos = reservaEntradaSchema.parse(entrada);
  const [zona, ahora] = [await ctx.restaurante.obtenerZonaHoraria(), ctx.reloj()];
  const fechaHora = await instanteLocal(ctx.db, datos.fecha, datos.hora, zona);
  exigirQueNoSeaPasado(fechaHora, ahora);

  return enTransaccion(ctx.db, async (tx) => {
    await exigirMesasActivas(tx, datos.mesaIds);
    const [creada] = await tx
      .insert(reservas)
      .values({
        nombreCliente: datos.nombreCliente,
        telefonoContacto: datos.telefonoContacto,
        fechaHora,
        personas: datos.personas,
        notas: datos.notas,
        creadoPor: idUsuario,
      })
      .returning({ id: reservas.id });
    await asignarMesas(tx, creada!.id, datos.mesaIds);

    const reserva = (await leerReserva(tx, creada!.id, zona, ahora))!;
    return { reserva, advertencias: await calcularAdvertencias(tx, reserva, zona) };
  });
}

export async function editarReserva(
  ctx: ContextoDeReservas,
  id: string,
  entrada: ReservaEntrada,
): Promise<ReservaGuardada> {
  const datos = reservaEntradaSchema.parse(entrada);
  const [zona, ahora] = [await ctx.restaurante.obtenerZonaHoraria(), ctx.reloj()];
  const fechaHora = await instanteLocal(ctx.db, datos.fecha, datos.hora, zona);

  return enTransaccion(ctx.db, async (tx) => {
    // Bloquea la reserva: si alguien marca "Llegó" en este instante, una de
    // las dos operaciones espera a la otra
    const [actual] = await tx
      .select({ estado: reservas.estado, fechaHora: reservas.fechaHora })
      .from(reservas)
      .where(eq(reservas.id, id))
      .for('update');
    if (!actual) throw reservaNoEncontrada();
    if (actual.estado !== 'PENDIENTE') throw reservaCerrada(actual.estado);
    // Corregir el nombre de una reserva de hace 20 minutos sí se puede; mover
    // la hora al pasado, no
    if (fechaHora.getTime() !== actual.fechaHora.getTime()) exigirQueNoSeaPasado(fechaHora, ahora);

    await exigirMesasActivas(tx, datos.mesaIds);
    await tx
      .update(reservas)
      .set({
        nombreCliente: datos.nombreCliente,
        telefonoContacto: datos.telefonoContacto,
        fechaHora,
        personas: datos.personas,
        notas: datos.notas,
      })
      .where(eq(reservas.id, id));
    await asignarMesas(tx, id, datos.mesaIds);

    const reserva = (await leerReserva(tx, id, zona, ahora))!;
    return { reserva, advertencias: await calcularAdvertencias(tx, reserva, zona) };
  });
}

/** Lee y BLOQUEA la reserva con sus mesas (primer eslabón del orden de bloqueo). */
async function bloquearReserva(tx: BaseDeDatos, id: string) {
  const [fila] = await tx
    .select({ estado: reservas.estado })
    .from(reservas)
    .where(eq(reservas.id, id))
    .for('update');
  if (!fila) throw reservaNoEncontrada();
  const asignadas = await tx
    .select({ mesaId: reservaMesas.mesaId })
    .from(reservaMesas)
    .where(eq(reservaMesas.reservaId, id));
  return { estado: fila.estado, mesaIds: asignadas.map((a) => a.mesaId) };
}

export async function cambiarEstadoReserva(
  ctx: ContextoDeReservas,
  id: string,
  entrada: unknown,
): Promise<Reserva> {
  const { estado } = cambioEstadoReservaSchema.parse(entrada);
  const [zona, ahora] = [await ctx.restaurante.obtenerZonaHoraria(), ctx.reloj()];

  return enTransaccion(ctx.db, async (tx) => {
    const actual = await bloquearReserva(tx, id);
    // Doble toque: ya estaba así, misión cumplida (no vuelve a ocupar mesas)
    if (actual.estado !== estado) {
      if (actual.estado !== 'PENDIENTE') throw reservaCerrada(actual.estado);

      if (estado === 'LLEGO') await llevarMesas(tx, actual.mesaIds, 'OCUPADA');
      else await liberarMesas(tx, actual.mesaIds);
      await tx.update(reservas).set({ estado }).where(eq(reservas.id, id));
    }
    return (await leerReserva(tx, id, zona, ahora))!;
  });
}

export async function apartarMesas(ctx: ContextoDeReservas, id: string): Promise<UnidadDeServicio> {
  return enTransaccion(ctx.db, async (tx) => {
    const actual = await bloquearReserva(tx, id);
    if (actual.estado !== 'PENDIENTE') throw reservaCerrada(actual.estado);
    return llevarMesas(tx, actual.mesaIds, 'RESERVADA');
  });
}

export function registrarGestionarReservas(
  app: FastifyInstance,
  { seguridad, ...ctx }: ContextoDeReservas & { seguridad: SeguridadContract },
): void {
  const personal = { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') };
  const idDe = (request: { params: unknown }) => parametroIdReservaSchema.parse(request.params).id;

  app.get('/api/v1/admin/reservas', personal, (request) => verAgenda(ctx, request.query));

  app.post('/api/v1/admin/reservas', personal, async (request, reply) => {
    const { id } = seguridad.usuarioDe(request);
    const guardada = await crearReserva(ctx, id, request.body as ReservaEntrada);
    return reply.code(201).send(guardada);
  });

  app.put('/api/v1/admin/reservas/:id', personal, (request) =>
    editarReserva(ctx, idDe(request), request.body as ReservaEntrada),
  );

  app.patch('/api/v1/admin/reservas/:id/estado', personal, (request) =>
    cambiarEstadoReserva(ctx, idDe(request), request.body),
  );

  app.post('/api/v1/admin/reservas/:id/apartar', personal, (request) =>
    apartarMesas(ctx, idDe(request)),
  );
}
