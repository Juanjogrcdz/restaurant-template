/**
 * Pruebas de INTEGRACIÓN del slice #18 (gestionar-reservas).
 *
 * El reloj está FIJO: miércoles 10 de marzo de 2027, 10:00 a. m. en Bogotá
 * (15:00 UTC; el seed usa America/Bogota, UTC−5 sin horario de verano). Así
 * "hoy", "en el pasado" y "próxima" no dependen del día en que corra la prueba.
 */
import type { Reserva, ReservaGuardada, UnidadDeServicio } from '@restaurante/shared';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { mesas, reservas, uniones } from '../../../../db/schema/mesas';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import {
  conSalon,
  mesaEnBD,
  tomarTurnoDelSalon,
  unirEnBD,
} from '../../../../shared/pruebas/mesas-de-prueba';
import {
  borrarUsuarioDePrueba,
  crearUsuarioDePrueba,
  iniciarSesion,
  type Pedir,
} from '../../../../shared/pruebas/sesiones';

afterAll(async () => {
  await cerrarConexion();
});

const AHORA = new Date('2027-03-10T15:00:00Z'); // 10:00 en Bogotá
const reloj = () => AHORA;
const HOY = '2027-03-10';

const URL = '/api/v1/admin/reservas';

interface DatosDeReserva {
  nombreCliente?: string;
  telefonoContacto?: string;
  fecha?: string;
  hora?: string;
  personas?: number;
  notas?: string;
  mesaIds: number[];
}

const datos = (parcial: DatosDeReserva) => ({
  nombreCliente: 'Familia Gómez',
  fecha: HOY,
  hora: '19:30',
  personas: 2,
  ...parcial,
});

const crear = (pedir: Pedir, parcial: DatosDeReserva) =>
  pedir({ method: 'POST', url: URL, payload: datos(parcial) });

async function crearOk(pedir: Pedir, parcial: DatosDeReserva): Promise<ReservaGuardada> {
  const respuesta = await crear(pedir, parcial);
  expect(respuesta.statusCode, respuesta.body).toBe(201);
  return respuesta.json<ReservaGuardada>();
}

const cambiarEstado = (pedir: Pedir, id: string, estado: string) =>
  pedir({ method: 'PATCH', url: `${URL}/${id}/estado`, payload: { estado } });
const apartar = (pedir: Pedir, id: string) =>
  pedir({ method: 'POST', url: `${URL}/${id}/apartar` });
const agenda = async (pedir: Pedir, dia?: string) =>
  (await pedir({ method: 'GET', url: dia ? `${URL}?dia=${dia}` : URL })).json<{
    dia: string;
    reservas: Reserva[];
  }>();

const estadoReserva = async (tx: BaseDeDatos, id: string) =>
  (await tx.select({ estado: reservas.estado }).from(reservas).where(eq(reservas.id, id)))[0]
    ?.estado;
const estadoUnion = async (tx: BaseDeDatos, id: number) =>
  (await tx.select({ estado: uniones.estado }).from(uniones).where(eq(uniones.id, id)))[0]?.estado;

const SALON = [
  { apodo: 'M1', capacidad: 2 },
  { apodo: 'M2', capacidad: 4 },
  { apodo: 'M4', capacidad: 2 },
  { apodo: 'M5', capacidad: 6 },
];

describe('POST /api/v1/admin/reservas', () => {
  it('anota la reserva: el día y la hora se interpretan en la zona del restaurante', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (tx, pedir, { M2 }) => {
        const { reserva, advertencias } = await crearOk(pedir, {
          mesaIds: [M2!.id],
          personas: 4,
          telefonoContacto: '300 123 4567',
          notas: 'Cumpleaños',
        });

        expect(advertencias).toEqual([]);
        expect(reserva).toMatchObject({
          nombreCliente: 'Familia Gómez',
          telefonoContacto: '300 123 4567',
          fecha: HOY,
          hora: '19:30',
          // 19:30 en Bogotá (UTC−5) = 00:30 UTC DEL DÍA SIGUIENTE
          fechaHora: '2027-03-11T00:30:00.000Z',
          personas: 4,
          notas: 'Cumpleaños',
          estado: 'PENDIENTE',
          mesas: [{ id: M2!.id, apodo: 'M2', capacidad: 4 }],
          esProxima: false,
        });

        // Quién la anotó queda registrado: el operador de la sesión. Es una
        // referencia LÓGICA a otro módulo (sin FK, ADR-03): se consulta con SQL
        // directo para no importar tablas de seguridad desde mesas
        const [autor] = await tx.execute<{ rol: string; email: string }>(
          sql`select u.rol, u.email from reservas r join usuarios_admin u on u.id = r.creado_por
              where r.id = ${reserva.id}`,
        );
        expect(autor?.rol).toBe('OPERADOR');
        expect(autor?.email).toMatch(/@prueba\.test$/);

        // Anotar una reserva NO cambia la mesa: apartarla es un botón (ADR-29)
        expect((await mesaEnBD(tx, M2!.id))!.estado).toBe('LIBRE');
      },
      reloj,
    ));

  it('avisa (sin bloquear) si vienen más personas que puestos', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M2, M4 }) => {
        const { advertencias } = await crearOk(pedir, { mesaIds: [M2!.id, M4!.id], personas: 7 });

        expect(advertencias).toEqual([
          {
            codigo: 'CAPACIDAD_INSUFICIENTE',
            mensaje: 'Vienen 7 personas y las mesas asignadas tienen 6 puestos.',
          },
        ]);
      },
      reloj,
    ));

  it('avisa si otra reserva PENDIENTE usa la misma mesa con menos de 2 horas de diferencia', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M2, M4, M5 }) => {
        const ana = await crearOk(pedir, {
          nombreCliente: 'Ana',
          hora: '19:00',
          mesaIds: [M2!.id, M4!.id],
        });
        await crearOk(pedir, { nombreCliente: 'Otra mesa', hora: '19:00', mesaIds: [M5!.id] });

        const cruce = await crearOk(pedir, {
          nombreCliente: 'Beto',
          hora: '20:45',
          mesaIds: [M4!.id],
        });
        expect(cruce.advertencias).toEqual([
          {
            codigo: 'CRUCE_DE_RESERVAS',
            mensaje: 'M4 también está reservada para Ana a las 19:00.',
          },
        ]);

        // A 2 horas exactas ya no se cruzan
        const lejos = await crearOk(pedir, { hora: '21:00', mesaIds: [M2!.id] });
        expect(lejos.advertencias).toEqual([]);

        // Una reserva CANCELADA ya no cuenta
        expect((await cambiarEstado(pedir, ana.reserva.id, 'CANCELADA')).statusCode).toBe(200);
        const libre = await crearOk(pedir, { hora: '19:30', mesaIds: [M2!.id] });
        expect(libre.advertencias.map((a) => a.mensaje)).toEqual([
          'M2 también está reservada para Familia Gómez a las 21:00.',
        ]);
      },
      reloj,
    ));

  it('rechaza una hora ya pasada, con 15 minutos de margen', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1 }) => {
        const pasada = await crear(pedir, { hora: '09:44', mesaIds: [M1!.id] });
        expect(pasada.statusCode).toBe(422);
        expect(pasada.json()).toMatchObject({ error: { codigo: 'RESERVA_EN_EL_PASADO' } });

        // "Llegaron hace 10 minutos y no alcancé a anotarlos": se puede
        expect((await crear(pedir, { hora: '09:50', mesaIds: [M1!.id] })).statusCode).toBe(201);
      },
      reloj,
    ));

  it('404 si una mesa no existe o está retirada del salón', () =>
    conSalon(
      'OPERADOR',
      [...SALON, { apodo: 'Vieja', activa: false }],
      async (_tx, pedir, { M1, Vieja }) => {
        for (const mesaIds of [[M1!.id, Vieja!.id], [999_999]]) {
          const respuesta = await crear(pedir, { mesaIds });
          expect(respuesta.statusCode).toBe(404);
          expect(respuesta.json()).toMatchObject({ error: { codigo: 'MESA_NO_ENCONTRADA' } });
        }
      },
      reloj,
    ));

  it('400 con datos inválidos (sin mesas, 0 personas, fecha que no existe)', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1 }) => {
        for (const malo of [
          { mesaIds: [] },
          { mesaIds: [M1!.id], personas: 0 },
          { mesaIds: [M1!.id], fecha: '2027-02-30' },
        ]) {
          expect((await crear(pedir, malo)).statusCode).toBe(400);
        }
      },
      reloj,
    ));
});

describe('GET /api/v1/admin/reservas (agenda)', () => {
  it('lista las reservas del día en orden, de medianoche a medianoche HORA DEL RESTAURANTE', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1, M2 }) => {
        await crearOk(pedir, { nombreCliente: 'Tarde', hora: '23:30', mesaIds: [M1!.id] });
        await crearOk(pedir, { nombreCliente: 'Pronto', hora: '10:45', mesaIds: [M2!.id] });
        await crearOk(pedir, { nombreCliente: 'Medio día', hora: '12:00', mesaIds: [M1!.id] });
        await crearOk(pedir, {
          nombreCliente: 'Mañana',
          fecha: '2027-03-11',
          hora: '00:15',
          mesaIds: [M1!.id],
        });

        // Sin ?dia: hoy (en Bogotá)
        const hoy = await agenda(pedir);
        expect(hoy.dia).toBe(HOY);
        // 23:30 en Bogotá ya es el 11 en UTC, pero es del día 10 del restaurante
        expect(hoy.reservas.map((r) => [r.nombreCliente, r.hora, r.esProxima])).toEqual([
          ['Pronto', '10:45', true],
          ['Medio día', '12:00', false],
          ['Tarde', '23:30', false],
        ]);

        const manana = await agenda(pedir, '2027-03-11');
        expect(manana.reservas.map((r) => r.nombreCliente)).toEqual(['Mañana']);
      },
      reloj,
    ));

  it('"hoy" es el día del RESTAURANTE: a las 10 p. m. en Bogotá, en UTC ya es mañana', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1 }) => {
        await crearOk(pedir, { nombreCliente: 'Última', hora: '23:00', mesaIds: [M1!.id] });

        const hoy = await agenda(pedir);
        expect(hoy.dia).toBe(HOY);
        expect(hoy.reservas.map((r) => [r.nombreCliente, r.esProxima])).toEqual([['Última', true]]);
      },
      () => new Date('2027-03-11T03:00:00Z'), // 22:00 del 10 en Bogotá
    ));

  it('400 con un día mal escrito', () =>
    conSalon(
      'OPERADOR',
      [],
      async (_tx, pedir) => {
        expect((await pedir({ method: 'GET', url: `${URL}?dia=mañana` })).statusCode).toBe(400);
      },
      reloj,
    ));
});

describe('PUT /api/v1/admin/reservas/:id', () => {
  it('corrige una reserva PENDIENTE (también sus mesas) y recalcula los avisos', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1, M5 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M1!.id], personas: 2 });

        const respuesta = await pedir({
          method: 'PUT',
          url: `${URL}/${reserva.id}`,
          payload: datos({ mesaIds: [M5!.id], personas: 8, hora: '20:00', notas: '  ' }),
        });

        expect(respuesta.statusCode).toBe(200);
        const editada = respuesta.json<ReservaGuardada>();
        expect(editada.reserva).toMatchObject({
          id: reserva.id,
          hora: '20:00',
          personas: 8,
          notas: null,
          mesas: [{ apodo: 'M5' }],
        });
        expect(editada.advertencias.map((a) => a.codigo)).toEqual(['CAPACIDAD_INSUFICIENTE']);
      },
      reloj,
    ));

  it('409 RESERVA_CERRADA si ya se cerró; 404 si no existe', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M1!.id] });
        await cambiarEstado(pedir, reserva.id, 'NO_LLEGO');

        const cerrada = await pedir({
          method: 'PUT',
          url: `${URL}/${reserva.id}`,
          payload: datos({ mesaIds: [M1!.id] }),
        });
        expect(cerrada.statusCode).toBe(409);
        expect(cerrada.json()).toMatchObject({
          error: { codigo: 'RESERVA_CERRADA', detalles: { estadoActual: 'NO_LLEGO' } },
        });

        const inexistente = await pedir({
          method: 'PUT',
          url: `${URL}/00000000-0000-4000-8000-000000000000`,
          payload: datos({ mesaIds: [M1!.id] }),
        });
        expect(inexistente.statusCode).toBe(404);
      },
      reloj,
    ));
});

describe('"Llegó": cierra la reserva y ocupa las mesas EN UNA SOLA transacción', () => {
  it('con varias mesas sueltas: las une y la unión nace OCUPADA', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (tx, pedir, { M2, M4 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M2!.id, M4!.id], personas: 6 });

        const respuesta = await cambiarEstado(pedir, reserva.id, 'LLEGO');

        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.json()).toMatchObject({ estado: 'LLEGO', esProxima: false });
        const [m2, m4] = [await mesaEnBD(tx, M2!.id), await mesaEnBD(tx, M4!.id)];
        expect(m2!.unionId).not.toBeNull();
        expect(m4!.unionId).toBe(m2!.unionId);
        expect(await estadoUnion(tx, m2!.unionId!)).toBe('OCUPADA');
      },
      reloj,
    ));

  it('con una sola mesa: la ocupa', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (tx, pedir, { M1 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M1!.id] });
        expect((await cambiarEstado(pedir, reserva.id, 'LLEGO')).statusCode).toBe(200);
        expect(await mesaEnBD(tx, M1!.id)).toMatchObject({ estado: 'OCUPADA', unionId: null });
      },
      reloj,
    ));

  it('409 MESAS_NO_DISPONIBLES si una mesa está ocupada por otro grupo: NADA cambia', () =>
    conSalon(
      'OPERADOR',
      [
        { apodo: 'M2', capacidad: 4 },
        { apodo: 'M4', capacidad: 2, estado: 'OCUPADA' },
      ],
      async (tx, pedir, { M2, M4 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M2!.id, M4!.id] });

        const respuesta = await cambiarEstado(pedir, reserva.id, 'LLEGO');

        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({
          error: { codigo: 'MESAS_NO_DISPONIBLES', mensaje: 'M4 está ocupada.' },
        });
        // Ni la reserva se cerró, ni se unió nada, ni la M2 se ocupó
        expect(await estadoReserva(tx, reserva.id)).toBe('PENDIENTE');
        expect(await mesaEnBD(tx, M2!.id)).toMatchObject({ estado: 'LIBRE', unionId: null });
        expect(await tx.select().from(uniones)).toEqual([]);
      },
      reloj,
    ));

  it('409 si las mesas están unidas con OTRAS mesas: eso lo decide una persona', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (tx, pedir, { M1, M2, M4 }) => {
        await unirEnBD(tx, [M1!.id, M2!.id]);
        const { reserva } = await crearOk(pedir, { mesaIds: [M2!.id, M4!.id] });

        const respuesta = await cambiarEstado(pedir, reserva.id, 'LLEGO');
        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({ error: { codigo: 'MESAS_NO_DISPONIBLES' } });
      },
      reloj,
    ));

  it('doble toque en "Llegó" responde 200 sin volver a tocar las mesas; luego no se puede cancelar', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M1!.id] });
        expect((await cambiarEstado(pedir, reserva.id, 'LLEGO')).statusCode).toBe(200);
        // La mesa ya está OCUPADA (por ESTE grupo): el segundo toque no falla
        expect((await cambiarEstado(pedir, reserva.id, 'LLEGO')).statusCode).toBe(200);

        const cancelar = await cambiarEstado(pedir, reserva.id, 'CANCELADA');
        expect(cancelar.statusCode).toBe(409);
        expect(cancelar.json()).toMatchObject({ error: { codigo: 'RESERVA_CERRADA' } });
      },
      reloj,
    ));
});

describe('"Apartar mesas" y cierre sin llegada', () => {
  it('apartar une y reserva; "Llegó" después OCUPA esa misma unión (no crea otra)', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (tx, pedir, { M2, M4 }) => {
        const { reserva } = await crearOk(pedir, { mesaIds: [M2!.id, M4!.id] });

        const apartada = await apartar(pedir, reserva.id);
        expect(apartada.statusCode).toBe(200);
        const unidad = apartada.json<UnidadDeServicio>();
        expect(unidad).toMatchObject({ tipo: 'UNION', nombre: 'M2-M4', estado: 'RESERVADA' });

        // Apartar otra vez no falla ni crea otra unión
        expect((await apartar(pedir, reserva.id)).json()).toMatchObject({ id: unidad.id });

        expect((await cambiarEstado(pedir, reserva.id, 'LLEGO')).statusCode).toBe(200);
        expect(await estadoUnion(tx, unidad.id)).toBe('OCUPADA');
        expect(await tx.select({ id: uniones.id }).from(uniones)).toEqual([{ id: unidad.id }]);
      },
      reloj,
    ));

  it.each(['NO_LLEGO', 'CANCELADA'])(
    '%s: lo apartado vuelve a LIBRE (la unión se conserva); lo ocupado no se toca',
    (estado) =>
      conSalon(
        'OPERADOR',
        SALON,
        async (tx, pedir, { M1, M2, M4 }) => {
          const { reserva } = await crearOk(pedir, { mesaIds: [M2!.id, M4!.id] });
          const unidad = (await apartar(pedir, reserva.id)).json<UnidadDeServicio>();
          const otra = await crearOk(pedir, { mesaIds: [M1!.id], hora: '20:00' });
          await apartar(pedir, otra.reserva.id);
          // Mientras tanto, a la M1 la ocupa alguien que llegó sin reserva
          await tx.update(mesas).set({ estado: 'OCUPADA' }).where(eq(mesas.id, M1!.id));

          expect((await cambiarEstado(pedir, reserva.id, estado)).statusCode).toBe(200);
          expect((await cambiarEstado(pedir, otra.reserva.id, estado)).statusCode).toBe(200);

          expect(await estadoUnion(tx, unidad.id)).toBe('LIBRE');
          expect((await mesaEnBD(tx, M2!.id))!.unionId).toBe(unidad.id);
          expect((await mesaEnBD(tx, M1!.id))!.estado).toBe('OCUPADA');
        },
        reloj,
      ),
  );

  it('409 al apartar si la mesa está ocupada, o si la reserva ya se cerró', () =>
    conSalon(
      'OPERADOR',
      [...SALON, { apodo: 'Llena', estado: 'OCUPADA' }],
      async (_tx, pedir, { M1, Llena }) => {
        const ocupada = await crearOk(pedir, { mesaIds: [Llena!.id] });
        expect((await apartar(pedir, ocupada.reserva.id)).json()).toMatchObject({
          error: { codigo: 'MESAS_NO_DISPONIBLES' },
        });

        const { reserva } = await crearOk(pedir, { mesaIds: [M1!.id] });
        await cambiarEstado(pedir, reserva.id, 'CANCELADA');
        expect((await apartar(pedir, reserva.id)).json()).toMatchObject({
          error: { codigo: 'RESERVA_CERRADA' },
        });
      },
      reloj,
    ));
});

describe('GET /api/v1/admin/salon incluye las reservas pendientes de hoy', () => {
  it('solo las de HOY y solo las PENDIENTES', () =>
    conSalon(
      'OPERADOR',
      SALON,
      async (_tx, pedir, { M1, M2 }) => {
        await crearOk(pedir, { nombreCliente: 'Hoy', mesaIds: [M1!.id] });
        const cerrada = await crearOk(pedir, { nombreCliente: 'Cancelada', mesaIds: [M2!.id] });
        await cambiarEstado(pedir, cerrada.reserva.id, 'CANCELADA');
        await crearOk(pedir, { nombreCliente: 'Mañana', fecha: '2027-03-11', mesaIds: [M1!.id] });

        const salon = (await pedir({ method: 'GET', url: '/api/v1/admin/salon' })).json<{
          reservasDeHoy: Reserva[];
        }>();
        expect(salon.reservasDeHoy.map((r) => r.nombreCliente)).toEqual(['Hoy']);
      },
      reloj,
    ));
});

describe('Condición de carrera', () => {
  // Sin transacción desechable: dos peticiones simultáneas necesitan dos
  // conexiones reales. Todo se crea y se borra al final.
  it('dos reservas con la misma mesa marcan "Llegó" A LA VEZ: solo una la ocupa', async () => {
    const apodos = ['carrera-R1', 'carrera-R2'];
    const emails = ['reservas-a@carrera.test', 'reservas-b@carrera.test'];
    const app = await construirApp({ db, reloj });

    const limpiar = async () => {
      const filas = await db
        .select({ unionId: mesas.unionId })
        .from(mesas)
        .where(inArray(mesas.apodo, apodos));
      await db.delete(reservas).where(inArray(reservas.nombreCliente, ['Carrera A', 'Carrera B']));
      await db.update(mesas).set({ unionId: null }).where(inArray(mesas.apodo, apodos));
      const idsUnion = filas.flatMap((f) => (f.unionId === null ? [] : [f.unionId]));
      if (idsUnion.length > 0) await db.delete(uniones).where(inArray(uniones.id, idsUnion));
      await db.delete(mesas).where(inArray(mesas.apodo, apodos));
      for (const email of emails) await borrarUsuarioDePrueba(db, email);
    };

    try {
      await db.transaction(async (guardia) => {
        await tomarTurnoDelSalon(guardia as unknown as typeof db);
        await correrLaCarrera();
      });
    } finally {
      await app.close();
    }

    async function correrLaCarrera() {
      try {
        await limpiar();
        const creadas = await db
          .insert(mesas)
          .values(apodos.map((apodo) => ({ apodo, capacidad: 2, ordenVisual: 900 })))
          .returning({ id: mesas.id });
        const mesaIds = creadas.map((m) => m.id);
        const [paseA, paseB] = [
          await iniciarSesion(app, await crearUsuarioDePrueba(db, 'OPERADOR', emails[0])),
          await iniciarSesion(app, await crearUsuarioDePrueba(db, 'OPERADOR', emails[1])),
        ];
        const anotar = async (cookies: typeof paseA, nombreCliente: string) =>
          (
            await app.inject({
              method: 'POST',
              url: URL,
              cookies,
              payload: datos({ nombreCliente, mesaIds }),
            })
          ).json<ReservaGuardada>().reserva.id;
        const [idA, idB] = [await anotar(paseA, 'Carrera A'), await anotar(paseB, 'Carrera B')];

        const llegar = () =>
          Promise.all(
            [
              [idA, paseA],
              [idB, paseB],
            ].map(([id, cookies]) =>
              app.inject({
                method: 'PATCH',
                url: `${URL}/${id as string}/estado`,
                cookies: cookies as typeof paseA,
                payload: { estado: 'LLEGO' },
              }),
            ),
          );

        // Una tercera conexión bloquea las mesas para que las dos peticiones
        // queden esperando y la carrera ocurra SIEMPRE (no según la suerte)
        let enCurso: ReturnType<typeof llegar> | undefined;
        await db.transaction(async (bloqueo) => {
          await bloqueo
            .select({ id: mesas.id })
            .from(mesas)
            .where(inArray(mesas.id, mesaIds))
            .for('update');
          enCurso = llegar();
          await new Promise((listo) => setTimeout(listo, 300));
        });
        const respuestas = await enCurso!;

        expect(respuestas.map((r) => r.statusCode).sort()).toEqual([200, 409]);
        // Una sola unión, ocupada, y una sola reserva cerrada como LLEGO
        const unionesDeLaCarrera = new Set(
          (await db.select({ u: mesas.unionId }).from(mesas).where(inArray(mesas.id, mesaIds))).map(
            (f) => f.u,
          ),
        );
        expect(unionesDeLaCarrera.size).toBe(1);
        const estados = await db
          .select({ estado: reservas.estado })
          .from(reservas)
          .where(inArray(reservas.id, [idA, idB]));
        expect(estados.map((e) => e.estado).sort()).toEqual(['LLEGO', 'PENDIENTE']);
      } finally {
        await limpiar();
      }
    }
  });
});
