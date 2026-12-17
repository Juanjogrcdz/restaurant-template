/**
 * Pruebas de INTEGRACIÓN del slice #10 (cambiar-estado-pedido).
 */
import { ESTADOS_PEDIDO, type EstadoPedido, puedeTransicionar } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { pedidos } from '../../../../db/schema/pedidos';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { insertarPedidoDePrueba } from '../../../../shared/pruebas/pedidos-de-prueba';
import {
  borrarUsuarioDePrueba,
  comoUsuario,
  crearUsuarioDePrueba,
  iniciarSesion,
  type Pedir,
} from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

const cambiar = (pedir: Pedir, id: string, cuerpo: object) =>
  pedir({ method: 'PATCH', url: `/api/v1/admin/pedidos/${id}/estado`, payload: cuerpo });

const estadoEnBD = async (tx: BaseDeDatos, id: string) =>
  (await tx.select({ estado: pedidos.estado }).from(pedidos).where(eq(pedidos.id, id)))[0]?.estado;

/** Corre la prueba como OPERADOR (el caso más común: la cocina y la caja). */
const comoOperador = (prueba: (tx: BaseDeDatos, pedir: Pedir) => Promise<void>) =>
  enTransaccionDesechable(db, (tx) => comoUsuario(tx, 'OPERADOR', (pedir) => prueba(tx, pedir)));

const todasLasParejas = ESTADOS_PEDIDO.flatMap((desde) =>
  ESTADOS_PEDIDO.filter((hacia) => hacia !== desde).map(
    (hacia) => [desde, hacia, puedeTransicionar(desde, hacia) ? 200 : 409] as const,
  ),
);

describe('PATCH /api/v1/admin/pedidos/:id/estado', () => {
  it.each(todasLasParejas)('%s → %s responde %i', async (desde, hacia, esperado) => {
    await comoOperador(async (tx, pedir) => {
      const pedido = await insertarPedidoDePrueba(tx, { estado: desde });

      const respuesta = await cambiar(pedir, pedido.id, { desde, estado: hacia });

      expect(respuesta.statusCode).toBe(esperado);
      expect(await estadoEnBD(tx, pedido.id)).toBe(esperado === 200 ? hacia : desde);
      if (esperado === 409) {
        expect(respuesta.json()).toMatchObject({
          error: { codigo: 'TRANSICION_INVALIDA', detalles: { desde, estado: hacia } },
        });
      }
    });
  });

  it('responde id, código, estado nuevo y la hora del cambio', async () => {
    await comoOperador(async (tx, pedir) => {
      const pedido = await insertarPedidoDePrueba(tx, {
        estado: 'EN_PROCESO',
        creadoEn: new Date('2026-12-01T12:00:00Z'),
      });

      const respuesta = await cambiar(pedir, pedido.id, { desde: 'EN_PROCESO', estado: 'PAGADO' });

      expect(respuesta.json()).toEqual({
        id: pedido.id,
        codigoCorto: pedido.codigoCorto,
        estado: 'PAGADO',
        actualizadoEn: expect.not.stringMatching(/^2026-12-01T12:00/) as unknown,
      });
    });
  });

  it('el mensaje de una transición inválida explica qué pasa', async () => {
    await comoOperador(async (tx, pedir) => {
      const pagado = await insertarPedidoDePrueba(tx, { estado: 'PAGADO' });
      const entregado = await insertarPedidoDePrueba(tx, { estado: 'ENTREGADO' });

      const cancelarPagado = await cambiar(pedir, pagado.id, {
        desde: 'PAGADO',
        estado: 'CANCELADO',
      });
      const tocarEntregado = await cambiar(pedir, entregado.id, {
        desde: 'ENTREGADO',
        estado: 'PAGADO',
      });

      expect(cancelarPagado.json()).toMatchObject({
        error: {
          mensaje: 'Un pedido pagado no puede pasar a cancelado.',
          detalles: { permitidos: ['ENTREGADO'] },
        },
      });
      expect(tocarEntregado.json()).toMatchObject({
        error: { mensaje: 'Un pedido entregado ya no puede cambiar de estado.' },
      });
    });
  });

  it('información vieja: si otro lo cambió mientras tanto → 409 PEDIDO_DESACTUALIZADO, sin tocar nada', async () => {
    await comoOperador(async (tx, pedir) => {
      // La cocina lo ve PENDIENTE_PAGO, pero la caja ya lo pasó a EN_PROCESO
      const pedido = await insertarPedidoDePrueba(tx, { estado: 'EN_PROCESO' });

      const respuesta = await cambiar(pedir, pedido.id, {
        desde: 'PENDIENTE_PAGO',
        estado: 'CANCELADO',
      });

      expect(respuesta.statusCode).toBe(409);
      expect(respuesta.json()).toMatchObject({
        error: {
          codigo: 'PEDIDO_DESACTUALIZADO',
          mensaje: expect.stringContaining('ahora está en proceso') as unknown,
          detalles: { estadoActual: 'EN_PROCESO' },
        },
      });
      // EN_PROCESO → CANCELADO es legal, pero NO se aplicó: la decisión se
      // tomó mirando un estado que ya no existía
      expect(await estadoEnBD(tx, pedido.id)).toBe('EN_PROCESO');
    });
  });

  it('repetir un cambio ya hecho (doble toque o reintento) → 200 sin modificar nada', async () => {
    await comoOperador(async (tx, pedir) => {
      const pedido = await insertarPedidoDePrueba(tx, { estado: 'EN_PROCESO' });
      const cuerpo = { desde: 'EN_PROCESO', estado: 'PAGADO' };

      const primera = await cambiar(pedir, pedido.id, cuerpo);
      const segunda = await cambiar(pedir, pedido.id, cuerpo);

      expect([primera.statusCode, segunda.statusCode]).toEqual([200, 200]);
      // La segunda no "volvió a pagar": misma hora de cambio
      expect(segunda.json()).toEqual(primera.json());
    });
  });

  it('el cliente ve el nuevo estado en la consulta pública', async () => {
    await comoOperador(async (tx, pedir) => {
      const pedido = await insertarPedidoDePrueba(tx);

      await cambiar(pedir, pedido.id, { desde: 'PENDIENTE_PAGO', estado: 'EN_PROCESO' });
      const publico = await pedir({ method: 'GET', url: `/api/v1/pedidos/${pedido.codigoCorto}` });

      expect(publico.json()).toMatchObject({ estado: 'EN_PROCESO' });
    });
  });

  it('el ADMIN también puede (matriz de permisos)', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'ADMIN', async (pedir) => {
        const pedido = await insertarPedidoDePrueba(tx);
        const respuesta = await cambiar(pedir, pedido.id, {
          desde: 'PENDIENTE_PAGO',
          estado: 'PAGADO',
        });
        expect(respuesta.statusCode).toBe(200);
      }),
    );
  });

  it.each([
    [
      'pedido inexistente',
      404,
      '00000000-0000-4000-8000-000000000000',
      { desde: 'PENDIENTE_PAGO', estado: 'PAGADO' },
    ],
    ['id que no es uuid', 400, 'PED-ABCDE', { desde: 'PENDIENTE_PAGO', estado: 'PAGADO' }],
    ['sin "desde"', 400, null, { estado: 'PAGADO' }],
    ['estado inventado', 400, null, { desde: 'PENDIENTE_PAGO', estado: 'REGALADO' }],
    ['mismo estado', 400, null, { desde: 'PENDIENTE_PAGO', estado: 'PENDIENTE_PAGO' }],
    ['campo extra', 400, null, { desde: 'PENDIENTE_PAGO', estado: 'PAGADO', total: '0' }],
  ] as const)('%s → %i (sin cambios)', async (_caso, esperado, idFijo, cuerpo) => {
    await comoOperador(async (tx, pedir) => {
      const pedido = await insertarPedidoDePrueba(tx);

      const respuesta = await cambiar(pedir, idFijo ?? pedido.id, cuerpo);

      expect(respuesta.statusCode).toBe(esperado);
      expect(await estadoEnBD(tx, pedido.id)).toBe<EstadoPedido>('PENDIENTE_PAGO');
    });
  });
});

describe('Concurrencia', () => {
  // Sin transacción desechable: hacen falta conexiones reales. Se limpia al final.
  it('la caja cobra y la cocina cancela A LA VEZ: gana uno, el otro recibe PEDIDO_DESACTUALIZADO', async () => {
    const email = 'concurrencia-pedido@prueba.test';
    const app = await construirApp({ db });
    let idPedido: string | undefined;
    try {
      await borrarUsuarioDePrueba(db, email);
      const cookies = await iniciarSesion(app, await crearUsuarioDePrueba(db, 'OPERADOR', email));
      const pedido = await insertarPedidoDePrueba(db);
      idPedido = pedido.id;
      const pedir = (estado: EstadoPedido) =>
        app.inject({
          method: 'PATCH',
          url: `/api/v1/admin/pedidos/${pedido.id}/estado`,
          cookies,
          payload: { desde: 'PENDIENTE_PAGO', estado },
        });

      // Una tercera conexión bloquea la fila: las dos peticiones llegan al
      // UPDATE y esperan. Al soltarla, PostgreSQL REVISA DE NUEVO el WHERE de
      // la que esperaba: el pedido ya no está PENDIENTE_PAGO y no lo toca.
      let enCurso: Promise<Awaited<ReturnType<typeof pedir>>[]> | undefined;
      await db.transaction(async (bloqueo) => {
        await bloqueo.select().from(pedidos).where(eq(pedidos.id, pedido.id)).for('update');
        enCurso = Promise.all([pedir('PAGADO'), pedir('CANCELADO')]);
        await new Promise((listo) => setTimeout(listo, 300));
      });
      const respuestas = await enCurso!;

      const codigos = respuestas.map((r) => r.statusCode).sort();
      expect(codigos).toEqual([200, 409]);
      const perdedora = respuestas.find((r) => r.statusCode === 409)!;
      expect(perdedora.json()).toMatchObject({ error: { codigo: 'PEDIDO_DESACTUALIZADO' } });
      const ganadora = respuestas.find((r) => r.statusCode === 200)!.json<{ estado: string }>();
      expect(await estadoEnBD(db, pedido.id)).toBe(ganadora.estado);
    } finally {
      if (idPedido) await db.delete(pedidos).where(eq(pedidos.id, idPedido));
      await borrarUsuarioDePrueba(db, email);
      await app.close();
    }
  });
});
