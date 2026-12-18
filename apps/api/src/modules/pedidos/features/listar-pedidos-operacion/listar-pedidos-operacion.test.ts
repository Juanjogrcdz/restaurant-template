/**
 * Pruebas de INTEGRACIÓN del slice #9 (listar-pedidos-operacion).
 *
 * Cada prueba marca sus pedidos con un nombre ÚNICO y filtra por él (q=...):
 * otras pruebas (las de concurrencia) crean pedidos reales por unos
 * milisegundos y una lista sin filtros podría verlos.
 */
import { type ListaPedidosOperacion, listaPedidosOperacionSchema } from '@restaurante/shared';
import { eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { pedidos } from '../../../../db/schema/pedidos';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { insertarPedidoDePrueba } from '../../../../shared/pruebas/pedidos-de-prueba';
import {
  comoUsuario,
  crearUsuarioDePrueba,
  iniciarSesion,
  type Pedir,
} from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

const comoOperador = (prueba: (tx: BaseDeDatos, pedir: Pedir) => Promise<void>) =>
  enTransaccionDesechable(db, (tx) => comoUsuario(tx, 'OPERADOR', (pedir) => prueba(tx, pedir)));

async function listar(pedir: Pedir, parametros: Record<string, string>) {
  const respuesta = await pedir({
    method: 'GET',
    url: `/api/v1/admin/pedidos?${new URLSearchParams(parametros).toString()}`,
  });
  return respuesta;
}

async function listarOk(pedir: Pedir, parametros: Record<string, string>) {
  const respuesta = await listar(pedir, parametros);
  expect(respuesta.statusCode, respuesta.body).toBe(200);
  // La respuesta cumple el contrato compartido (lo que la web va a leer)
  return listaPedidosOperacionSchema.parse(respuesta.json());
}

/** Un apellido inventado y único por prueba (solo letras). */
const marca = () =>
  `Zq${randomUUID()
    .replace(/[^a-f]/g, '')
    .slice(0, 8)}`;

const hora = (texto: string) => new Date(`2099-01-01T${texto}:00Z`);

describe('GET /api/v1/admin/pedidos', () => {
  it('trae TODOS los datos para atender, del más reciente al más antiguo', async () => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      await insertarPedidoDePrueba(tx, {
        nombreCliente: `Viejo ${apellido}`,
        creadoEn: hora('10:00'),
      });
      const domicilio = await insertarPedidoDePrueba(tx, {
        nombreCliente: `Ana ${apellido}`,
        tipoEntrega: 'DOMICILIO',
        direccionEntrega: 'Carrera 45 # 67-89',
        notasGenerales: 'Timbre dañado',
        creadoEn: hora('12:00'),
        items: [
          { nombre: 'Limonada', precio: '7000.00', cantidad: 2 },
          { nombre: 'Bandeja paisa', precio: '32000.00', cantidad: 1, notas: 'Sin chicharrón' },
        ],
      });
      await insertarPedidoDePrueba(tx, {
        nombreCliente: `Medio ${apellido}`,
        creadoEn: hora('11:00'),
      });

      const { pedidos: lista, siguienteCursor } = await listarOk(pedir, { q: apellido });

      expect(lista.map((p) => p.nombreCliente.split(' ')[0])).toEqual(['Ana', 'Medio', 'Viejo']);
      expect(siguienteCursor).toBeNull();
      expect(lista[0]).toEqual({
        id: domicilio.id,
        codigoCorto: domicilio.codigoCorto,
        estado: 'PENDIENTE_PAGO',
        nombreCliente: `Ana ${apellido}`,
        telefonoContacto: '3001234567',
        tipoEntrega: 'DOMICILIO',
        direccionEntrega: 'Carrera 45 # 67-89',
        notasGenerales: 'Timbre dañado',
        items: [
          {
            nombre: 'Bandeja paisa',
            cantidad: 1,
            precioUnitario: '32000.00',
            subtotal: '32000.00',
            notas: 'Sin chicharrón',
          },
          {
            nombre: 'Limonada',
            cantidad: 2,
            precioUnitario: '7000.00',
            subtotal: '14000.00',
            notas: null,
          },
        ],
        total: '46000.00',
        creadoEn: '2099-01-01T12:00:00.000Z',
        actualizadoEn: '2099-01-01T12:00:00.000Z',
      });
    });
  });

  it('filtra por uno o varios estados', async () => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      for (const estado of ['PENDIENTE_PAGO', 'EN_PROCESO', 'PAGADO', 'CANCELADO'] as const) {
        await insertarPedidoDePrueba(tx, { nombreCliente: `${estado} ${apellido}`, estado });
      }

      const uno = await listarOk(pedir, { q: apellido, estado: 'PAGADO' });
      const varios = await listarOk(pedir, { q: apellido, estado: 'EN_PROCESO,PENDIENTE_PAGO' });

      expect(uno.pedidos.map((p) => p.estado)).toEqual(['PAGADO']);
      expect(varios.pedidos.map((p) => p.estado).sort()).toEqual(['EN_PROCESO', 'PENDIENTE_PAGO']);
    });
  });

  it.each([
    ['sin tildes', 'maria nunez'],
    ['en mayúsculas y con tildes', 'MARÍA NÚÑEZ'],
    ['solo una parte', 'ñez'],
  ])('busca por nombre %s', async (_caso, busqueda) => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      await insertarPedidoDePrueba(tx, { nombreCliente: `María Núñez ${apellido}` });
      await insertarPedidoDePrueba(tx, { nombreCliente: `Pedro Gómez ${apellido}` });

      const { pedidos: lista } = await listarOk(pedir, { q: `${busqueda}` });
      const deEstaPrueba = lista.filter((p) => p.nombreCliente.endsWith(apellido));

      expect(deEstaPrueba.map((p) => p.nombreCliente)).toEqual([`María Núñez ${apellido}`]);
    });
  });

  it('busca por código: completo, en minúsculas o solo una parte', async () => {
    await comoOperador(async (tx, pedir) => {
      const pedido = await insertarPedidoDePrueba(tx, { codigoCorto: 'PED-Z9Y8X' });

      for (const busqueda of ['PED-Z9Y8X', 'ped-z9y8x', 'z9y8', ' Z9Y 8X ']) {
        const { pedidos: lista } = await listarOk(pedir, { q: busqueda });
        expect(
          lista.map((p) => p.id),
          busqueda,
        ).toEqual([pedido.id]);
      }
    });
  });

  it('"%" y "_" se buscan como texto, no como comodines', async () => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      await insertarPedidoDePrueba(tx, { nombreCliente: `Ana ${apellido}` });
      await insertarPedidoDePrueba(tx, { nombreCliente: `Ana 100% ${apellido}` });

      const porciento = await listarOk(pedir, { q: `% ${apellido}` });
      const guion = await listarOk(pedir, { q: `_${apellido}` });

      expect(porciento.pedidos.map((p) => p.nombreCliente)).toEqual([`Ana 100% ${apellido}`]);
      expect(guion.pedidos).toEqual([]);
    });
  });

  it('pagina con el cursor: sin repetidos ni saltos, y la última página lo dice', async () => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      for (let i = 1; i <= 5; i++) {
        await insertarPedidoDePrueba(tx, {
          nombreCliente: `${i} ${apellido}`,
          creadoEn: hora(`1${i}:00`),
        });
      }

      const vistos: string[] = [];
      let cursor: string | null = null;
      const tamanos: number[] = [];
      do {
        const pagina: ListaPedidosOperacion = await listarOk(pedir, {
          q: apellido,
          limite: '2',
          ...(cursor && { cursor }),
        });
        tamanos.push(pagina.pedidos.length);
        vistos.push(...pagina.pedidos.map((p) => p.nombreCliente[0]!));
        cursor = pagina.siguienteCursor;
      } while (cursor);

      expect(tamanos).toEqual([2, 2, 1]);
      expect(vistos).toEqual(['5', '4', '3', '2', '1']);
    });
  });

  it('un pedido nuevo mientras se pagina NO corre la lista (a diferencia de OFFSET)', async () => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      for (let i = 1; i <= 3; i++) {
        await insertarPedidoDePrueba(tx, {
          nombreCliente: `${i} ${apellido}`,
          creadoEn: hora(`1${i}:00`),
        });
      }
      const primera = await listarOk(pedir, { q: apellido, limite: '2' });

      // Llega un pedido nuevo (el más reciente de todos)
      await insertarPedidoDePrueba(tx, {
        nombreCliente: `nuevo ${apellido}`,
        creadoEn: hora('20:00'),
      });
      const segunda = await listarOk(pedir, {
        q: apellido,
        limite: '2',
        cursor: primera.siguienteCursor!,
      });

      expect(primera.pedidos.map((p) => p.nombreCliente[0])).toEqual(['3', '2']);
      // Con OFFSET=2 se habría visto "2" repetido; con el cursor, sigue en "1"
      expect(segunda.pedidos.map((p) => p.nombreCliente[0])).toEqual(['1']);
    });
  });

  it('pedidos creados en el MISMO milisegundo (distintos microsegundos) no se pierden', async () => {
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      const microsegundos = ['000101', '000202', '000303'];
      for (const [i, micro] of microsegundos.entries()) {
        const pedido = await insertarPedidoDePrueba(tx, { nombreCliente: `${i + 1} ${apellido}` });
        await tx
          .update(pedidos)
          .set({ creadoEn: sql`${`2099-06-01 10:00:00.${micro}+00`}::timestamptz` })
          .where(eq(pedidos.id, pedido.id));
      }

      const vistos: string[] = [];
      let cursor: string | null = null;
      do {
        const pagina: ListaPedidosOperacion = await listarOk(pedir, {
          q: apellido,
          limite: '1',
          ...(cursor && { cursor }),
        });
        vistos.push(...pagina.pedidos.map((p) => p.nombreCliente[0]!));
        cursor = pagina.siguienteCursor;
      } while (cursor && vistos.length < 10);

      // Si el cursor pasara por un Date de JavaScript (milisegundos), la
      // segunda página compararía contra 10:00:00.000 y se perderían pedidos
      expect(vistos).toEqual(['3', '2', '1']);
    });
  });

  it('pedidos con la hora EXACTAMENTE igual se desempatan por id (no se pierde ninguno)', async () => {
    // Pasa en la vida real: now() da la misma hora a todo lo de una transacción
    await comoOperador(async (tx, pedir) => {
      const apellido = marca();
      const ids = new Set<string>();
      for (let i = 1; i <= 3; i++) {
        const pedido = await insertarPedidoDePrueba(tx, {
          nombreCliente: `${i} ${apellido}`,
          creadoEn: hora('15:00'),
        });
        ids.add(pedido.id);
      }

      const vistos: string[] = [];
      let cursor: string | null = null;
      do {
        const pagina: ListaPedidosOperacion = await listarOk(pedir, {
          q: apellido,
          limite: '1',
          ...(cursor && { cursor }),
        });
        vistos.push(...pagina.pedidos.map((p) => p.id));
        cursor = pagina.siguienteCursor;
      } while (cursor && vistos.length < 10);

      expect(vistos).toHaveLength(3);
      expect(new Set(vistos)).toEqual(ids);
    });
  });

  it.each([
    ['cursor que no es base64 de nada', { cursor: '%%%' }],
    ['cursor con otro contenido', { cursor: Buffer.from('["ayer","x"]').toString('base64url') }],
  ])('%s → 400 CURSOR_INVALIDO', async (_caso, parametros) => {
    await comoOperador(async (_tx, pedir) => {
      const respuesta = await listar(pedir, parametros);
      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'CURSOR_INVALIDO' } });
    });
  });

  it.each([
    ['estado inventado', { estado: 'REGALADO' }],
    ['límite 500', { limite: '500' }],
    ['parámetro desconocido', { orden: 'asc' }],
  ])('%s → 400', async (_caso, parametros) => {
    await comoOperador(async (_tx, pedir) => {
      expect((await listar(pedir, parametros)).statusCode).toBe(400);
    });
  });
});

describe('Rendimiento: el índice del orden de la lista', () => {
  /**
   * Con pocos pedidos PostgreSQL prefiere leer la tabla (es lo más barato), así
   * que aquí se le PROHÍBE leerla entera y ordenar en memoria: si aun así el
   * plan necesita un Sort, el índice (creado_en, id) no sirve para este orden.
   * Atrapa que alguien lo borre o lo declare .desc() (sale "DESC NULLS LAST"
   * y no coincide con ORDER BY ... DESC, que pone los nulos primero: medido).
   * Las consultas imitan el ORDER BY y el cursor de listarPedidosOperacion.
   */
  async function plan(tx: BaseDeDatos, consulta: string): Promise<string> {
    await tx.execute(sql`set local enable_seqscan = off`);
    await tx.execute(sql`set local enable_sort = off`);
    const filas = await tx.execute<{ 'QUERY PLAN': string }>(sql.raw(`explain ${consulta}`));
    return filas.map((f) => f['QUERY PLAN']).join('\n');
  }

  it.each([
    ['"Todos", primera página', ''],
    [
      '"Cargar más" (comparación de parejas del cursor)',
      `where (creado_en, id) < ('2026-01-01 00:00:00+00'::timestamptz, '${randomUUID()}'::uuid)`,
    ],
  ])('%s: recorre el índice, sin ordenar en memoria', async (_nombre, donde) => {
    await enTransaccionDesechable(db, async (tx) => {
      const texto = await plan(
        tx,
        `select id from pedidos ${donde} order by creado_en desc, id desc limit 31`,
      );
      expect(texto).toContain('pedidos_creado_id_idx');
      expect(texto).not.toMatch(/\bSort\b/);
    });
  });
});

describe('Datos personales fuera de los logs', () => {
  it('la búsqueda (?q=nombre del cliente) no queda escrita en el log de la petición', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const lineas: string[] = [];
      const app = await construirApp({
        db: tx,
        destinoDeLogs: { write: (linea) => lineas.push(linea) },
        nivelDeLogs: 'info',
      });
      try {
        const cookies = await iniciarSesion(app, await crearUsuarioDePrueba(tx, 'OPERADOR'));

        await app.inject({
          method: 'GET',
          url: `/api/v1/admin/pedidos?${new URLSearchParams({ q: 'María Núñez' }).toString()}`,
          cookies,
        });

        const log = lineas.join('\n');
        // Sí se registró la petición (la ruta sirve para diagnosticar)...
        expect(log).toContain('"url":"/api/v1/admin/pedidos"');
        // ...pero no lo que se buscó, ni codificado ni sin codificar
        expect(log).not.toMatch(/Mar%C3%ADa|María|N%C3%BA|q=/);
      } finally {
        await app.close();
      }
    });
  });
});
