/**
 * Pruebas de INTEGRACIÓN del slice #19 (salon-en-vivo).
 *
 * Un canal SSE nunca "termina", así que app.inject() (que espera la respuesta
 * completa) se quedaría esperando. Estas pruebas ponen la app a escuchar en un
 * puerto de verdad y leen el canal con fetch, mensaje por mensaje, como lo
 * hará la app. Las escrituras sí van con inject: el canal es de la app, no
 * del puerto.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { env } from '../../../../shared/config/env';
import { prepararSalon } from '../../../../shared/pruebas/mesas-de-prueba';
import type { RolAdmin } from '@restaurante/shared';
import { crearUsuarioDePrueba, iniciarSesion } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';
import type { OpcionesDelCanal } from './salon-en-vivo';
import { msHastaCerrar } from './salon-en-vivo';
import { type CanalDelSalon, crearCanalDelSalon } from '../../canal-del-salon';

afterAll(async () => {
  await cerrarConexion();
});

const RUTA = '/api/v1/admin/salon/eventos';

/** Lector de un canal SSE: entrega un mensaje completo a la vez. */
interface Canal {
  respuesta: Response;
  /** El siguiente mensaje (sin la línea vacía final), o null si el servidor cerró. */
  siguiente(): Promise<string | null>;
  /** true si en `ms` no llega ningún mensaje (para probar que algo NO avisó). */
  nadaEn(ms: number): Promise<boolean>;
  cerrar(): Promise<void>;
}

async function abrirCanal(base: string, cookie: string, origen?: string): Promise<Canal> {
  const controlador = new AbortController();
  const respuesta = await fetch(`${base}${RUTA}`, {
    headers: { cookie: `sesion=${cookie}`, ...(origen && { origin: origen }) },
    signal: controlador.signal,
  });
  // Solo un 200 es un canal; un error (429...) se deja para leerlo como JSON
  const lector = respuesta.status === 200 ? respuesta.body?.getReader() : undefined;
  const decodificador = new TextDecoder();
  let pendiente = '';
  // Una sola lectura en curso a la vez: si "nadaEn" deja de esperar, la misma
  // lectura se retoma en el siguiente llamado (no se pierde ningún trozo)
  let lectura: ReturnType<NonNullable<typeof lector>['read']> | undefined;
  let terminado = false;

  /** Espera el siguiente mensaje completo hasta `ms`; undefined si no llegó a tiempo. */
  async function esperarMensaje(ms: number): Promise<string | null | undefined> {
    const limite = Date.now() + ms;
    while (!pendiente.includes('\n\n')) {
      if (terminado || !lector) return null;
      lectura ??= lector.read();
      const resto = limite - Date.now();
      if (resto <= 0) return undefined;
      const resultado = await Promise.race([
        lectura,
        new Promise<'tiempo'>((listo) => setTimeout(() => listo('tiempo'), resto)),
      ]);
      if (resultado === 'tiempo') return undefined;
      lectura = undefined;
      if (resultado.done) {
        terminado = true;
        return null;
      }
      pendiente += decodificador.decode(resultado.value as Uint8Array, { stream: true });
    }
    const fin = pendiente.indexOf('\n\n');
    const mensaje = pendiente.slice(0, fin);
    pendiente = pendiente.slice(fin + 2);
    return mensaje;
  }

  return {
    respuesta,
    async siguiente() {
      const mensaje = await esperarMensaje(3000);
      if (mensaje === undefined) throw new Error(`Sin mensajes en 3 s. Recibido: ${pendiente}`);
      return mensaje;
    },
    async nadaEn(ms) {
      return (await esperarMensaje(ms)) === undefined;
    },
    async cerrar() {
      controlador.abort();
      // También un cuerpo sin leer (un 429): si no, su conexión sigue "ocupada"
      // y el servidor esperaría por ella al apagarse
      await (lector ?? respuesta.body)?.cancel().catch(() => undefined);
    },
  };
}

const salon = (version: number) => `event: salon\ndata: {"version":${version}}`;

/**
 * Una app escuchando en un puerto libre, con un salón de 3 mesas y una sesión
 * ADMIN. Todo dentro de una transacción desechable.
 */
function conAppEscuchando(
  prueba: (contexto: {
    app: FastifyInstance;
    base: string;
    cookie: string;
    mesas: Awaited<ReturnType<typeof prepararSalon>>;
    abrir: (origen?: string) => Promise<Canal>;
    canalDelSalon: CanalDelSalon;
  }) => Promise<void>,
  opciones: OpcionesDelCanal = {},
  rol: RolAdmin = 'ADMIN',
) {
  return enTransaccionDesechable(db, async (tx) => {
    const mesas = await prepararSalon(tx, [{ apodo: 'M1' }, { apodo: 'M2' }, { apodo: 'M3' }]);
    const canalDelSalon = crearCanalDelSalon();
    const app = await construirApp({ db: tx, salonEnVivo: { canal: canalDelSalon, ...opciones } });
    const abiertos: Canal[] = [];
    try {
      const base = await app.listen({ port: 0, host: '127.0.0.1' });
      const { sesion: cookie } = await iniciarSesion(app, await crearUsuarioDePrueba(tx, rol));
      const abrir = async (origen?: string) => {
        const canal = await abrirCanal(base, cookie, origen);
        abiertos.push(canal);
        return canal;
      };
      await prueba({ app, base, cookie, mesas, abrir, canalDelSalon });
    } finally {
      for (const canal of abiertos) await canal.cerrar();
      await app.close();
    }
  });
}

/** Petición de escritura con la misma sesión (no necesita el puerto). */
const escribir = (
  app: FastifyInstance,
  cookie: string,
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
) => app.inject({ method, url, payload, cookies: { sesion: cookie } });

describe('GET /api/v1/admin/salon/eventos', () => {
  it('sin sesión: 401 (el guardia actúa antes de abrir el canal)', async () => {
    const app = await construirApp({ db });
    try {
      expect((await app.inject({ method: 'GET', url: RUTA })).statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('abre un canal privado de eventos y envía de inmediato la versión actual', () =>
    conAppEscuchando(async ({ abrir }) => {
      const canal = await abrir();

      expect(canal.respuesta.status).toBe(200);
      expect(canal.respuesta.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
      expect(canal.respuesta.headers.get('cache-control')).toBe('no-store');
      expect(canal.respuesta.headers.get('x-accel-buffering')).toBe('no');
      expect(await canal.siguiente()).toBe('retry: 3000');
      expect(await canal.siguiente()).toBe(salon(0));
    }));

  it('el OPERADOR también puede abrirlo', () =>
    conAppEscuchando(
      async ({ abrir }) => {
        expect((await abrir()).respuesta.status).toBe(200);
      },
      {},
      'OPERADOR',
    ));

  it('lleva los encabezados CORS para el origen permitido', () =>
    conAppEscuchando(async ({ abrir }) => {
      const [origen] = env.CORS_ORIGINS;
      const canal = await abrir(origen);
      expect(canal.respuesta.headers.get('access-control-allow-origin')).toBe(origen);
    }));

  it('un cambio exitoso avisa a TODOS los dispositivos; un 409 y una lectura no avisan', () =>
    conAppEscuchando(async ({ app, cookie, mesas: { M1 }, abrir }) => {
      const [tableta, celular] = [await abrir(), await abrir()];
      for (const canal of [tableta, celular]) {
        await canal.siguiente(); // retry
        await canal.siguiente(); // versión 0
      }

      const cambiar = (desde: string, estado: string) =>
        escribir(app, cookie, 'PATCH', `/api/v1/admin/mesas/${M1!.id}/estado`, { desde, estado });
      expect((await cambiar('LIBRE', 'OCUPADA')).statusCode).toBe(200);
      // "Desde RESERVADA", pero ya está OCUPADA: 409 desactualizada, no cambió nada
      expect((await cambiar('RESERVADA', 'LIBRE')).statusCode).toBe(409);
      expect(
        (
          await app.inject({
            method: 'GET',
            // Una lectura con el prefijo de las escrituras: no debe avisar por ser GET
            url: '/api/v1/admin/reservas',
            cookies: { sesion: cookie },
          })
        ).statusCode,
      ).toBe(200);
      expect((await cambiar('OCUPADA', 'LIBRE')).statusCode).toBe(200);

      // Solo dos avisos (versiones 1 y 2), y NADA más: ni el 409 ni el GET avisaron
      for (const canal of [tableta, celular]) {
        expect(await canal.siguiente()).toBe(salon(1));
        expect(await canal.siguiente()).toBe(salon(2));
        expect(await canal.nadaEn(300)).toBe(true);
      }
    }));

  it('avisan las escrituras de todo el módulo: mesas, uniones y reservas', () =>
    conAppEscuchando(async ({ app, cookie, mesas: { M2, M3 }, abrir }) => {
      const canal = await abrir();
      await canal.siguiente();
      await canal.siguiente();

      const nueva = await escribir(app, cookie, 'POST', '/api/v1/admin/mesas', {
        apodo: 'Terraza',
        capacidad: 4,
      });
      expect(nueva.statusCode).toBe(201);
      expect(await canal.siguiente()).toBe(salon(1));

      const union = await escribir(app, cookie, 'POST', '/api/v1/admin/uniones', {
        mesaIds: [M2!.id, M3!.id],
      });
      expect(union.statusCode).toBe(201);
      expect(await canal.siguiente()).toBe(salon(2));

      const reserva = await escribir(app, cookie, 'POST', '/api/v1/admin/reservas', {
        nombreCliente: 'Ana',
        fecha: '2099-01-01',
        hora: '20:00',
        personas: 2,
        mesaIds: [M2!.id],
      });
      expect(reserva.statusCode).toBe(201);
      expect(await canal.siguiente()).toBe(salon(3));
    }));

  it('envía un latido para que ningún proxy corte la conexión por silencio', () =>
    conAppEscuchando(
      async ({ abrir }) => {
        const canal = await abrir();
        await canal.siguiente();
        await canal.siguiente();
        expect(await canal.siguiente()).toBe(': latido');
      },
      { latidoMs: 50 },
    ));

  it('el servidor cierra la conexión al cumplir la duración máxima (el cliente se reconecta)', () =>
    conAppEscuchando(
      async ({ abrir }) => {
        const canal = await abrir();
        await canal.siguiente();
        await canal.siguiente();
        expect(await canal.siguiente()).toBeNull();

        // Al reconectar, el guardia revisa el pase otra vez y llega la versión actual
        const otra = await abrir();
        expect(otra.respuesta.status).toBe(200);
      },
      { duracionMaximaMs: 150 },
    ));

  it('al desconectarse un dispositivo, deja de escuchar el canal (no queda ocupando memoria)', () =>
    conAppEscuchando(async ({ abrir, canalDelSalon }) => {
      const canal = await abrir();
      await canal.siguiente();
      expect(canalDelSalon.oyentes()).toBe(1);

      await canal.cerrar();
      // El servidor se entera del cierre un instante después
      for (let intento = 0; canalDelSalon.oyentes() > 0 && intento < 40; intento++) {
        await new Promise((listo) => setTimeout(listo, 25));
      }
      expect(canalDelSalon.oyentes()).toBe(0);
    }));

  it('tope de conexiones por usuario: 429, y al cerrar una se libera el cupo', () =>
    conAppEscuchando(
      async ({ abrir }) => {
        const primera = await abrir();
        await abrir();

        const tercera = await abrir();
        expect(tercera.respuesta.status).toBe(429);
        expect(await tercera.respuesta.json()).toMatchObject({
          error: { codigo: 'DEMASIADAS_CONEXIONES' },
        });

        await primera.cerrar();
        // El servidor se entera del cierre un instante después
        let otra = await abrir();
        for (let intento = 0; otra.respuesta.status === 429 && intento < 20; intento++) {
          await new Promise((listo) => setTimeout(listo, 25));
          otra = await abrir();
        }
        expect(otra.respuesta.status).toBe(200);
      },
      { maxConexionesPorUsuario: 2 },
    ));

  it('al apagar la app, las conexiones abiertas se terminan (el apagado no se queda esperando)', () =>
    conAppEscuchando(async ({ app, abrir }) => {
      const canal = await abrir();
      await canal.siguiente();
      await canal.siguiente();

      await app.close();
      expect(await canal.siguiente()).toBeNull();
    }));
});

describe('msHastaCerrar', () => {
  const ahora = new Date('2027-03-10T15:00:00Z');
  const en = (minutos: number) => new Date(ahora.getTime() + minutos * 60_000);

  it('cierra al vencer la sesión si vence antes del máximo', () => {
    expect(msHastaCerrar(en(3), ahora, 10 * 60_000)).toBe(3 * 60_000);
  });

  it('cierra al máximo si la sesión dura más', () => {
    expect(msHastaCerrar(en(120), ahora, 10 * 60_000)).toBe(10 * 60_000);
  });

  it('una sesión ya vencida cierra de inmediato (nunca un tiempo negativo)', () => {
    expect(msHastaCerrar(en(-1), ahora, 10 * 60_000)).toBe(0);
  });
});
