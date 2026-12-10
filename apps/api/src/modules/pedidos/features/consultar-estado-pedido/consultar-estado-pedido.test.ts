/**
 * Pruebas de INTEGRACIÓN del slice #8 (PostgreSQL con datos demo).
 * Los pedidos se crean dentro de una transacción desechable.
 */
import {
  crearPedidoSchema,
  errorApiSchema,
  type PedidoCreado,
  pedidoPublicoSchema,
} from '@restaurante/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { idDePlato } from '../../../../shared/pruebas/datos-de-catalogo';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';
import { crearCatalogoContract } from '../../../catalogo/contracts/catalogo-contract';
import { crearRestauranteContract } from '../../../restaurante/contracts/restaurante-contract';
import { crearPedido } from '../crear-pedido/crear-pedido';

const MARTES_MEDIODIA = () => new Date('2026-12-01T12:00:00-05:00');

/** Datos personales del pedido de prueba: NINGUNO debe salir en la consulta pública. */
const DATOS_PRIVADOS = {
  nombreCliente: 'Ana María Pérez',
  telefonoContacto: '3009998877',
  direccionEntrega: 'Carrera 45 # 67-89 apto 1201',
  notasGenerales: 'Dejar con el portero Julián',
  notasPlato: 'Alergia al maní',
};

async function crearPedidoDePrueba(tx: BaseDeDatos): Promise<PedidoCreado> {
  const pedido = crearPedidoSchema.parse({
    nombreCliente: DATOS_PRIVADOS.nombreCliente,
    telefonoContacto: DATOS_PRIVADOS.telefonoContacto,
    tipoEntrega: 'DOMICILIO',
    direccionEntrega: DATOS_PRIVADOS.direccionEntrega,
    notasGenerales: DATOS_PRIVADOS.notasGenerales,
    items: [
      {
        platoId: await idDePlato(db, 'Bandeja paisa'),
        cantidad: 2,
        notas: DATOS_PRIVADOS.notasPlato,
      },
      { platoId: await idDePlato(db, 'Limonada de coco'), cantidad: 1 },
    ],
  });
  return crearPedido(pedido, {
    db: tx,
    restaurante: crearRestauranteContract({ db: tx, reloj: MARTES_MEDIODIA }),
    catalogo: crearCatalogoContract({ db: tx }),
  });
}

async function consultar(codigo: string, baseDeDatos: BaseDeDatos) {
  const app = await construirApp({ db: baseDeDatos });
  try {
    return await app.inject({
      method: 'GET',
      url: `/api/v1/pedidos/${encodeURIComponent(codigo)}`,
    });
  } finally {
    await app.close();
  }
}

afterAll(async () => {
  await cerrarConexion();
});

describe('GET /api/v1/pedidos/:codigoCorto', () => {
  it('responde 200 con estado, ítems, total y entrega (contrato compartido)', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const { codigoCorto } = await crearPedidoDePrueba(tx);

      const respuesta = await consultar(codigoCorto, tx);

      expect(respuesta.statusCode).toBe(200);
      const pedido = pedidoPublicoSchema.parse(respuesta.json());
      expect(pedido).toMatchObject({
        codigoCorto,
        estado: 'PENDIENTE_PAGO',
        total: '73000.00',
        tipoEntrega: 'DOMICILIO',
        items: [
          { nombre: 'Bandeja paisa', cantidad: 2, subtotal: '64000.00' },
          { nombre: 'Limonada de coco', cantidad: 1, subtotal: '9000.00' },
        ],
      });
      // La fecha es reciente (no viene vacía ni de otro pedido)
      expect(Date.now() - Date.parse(pedido.creadoEn)).toBeLessThan(60_000);
    });
  });

  it('NO expone nombre, teléfono, dirección ni notas del cliente', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const { codigoCorto } = await crearPedidoDePrueba(tx);

      const respuesta = await consultar(codigoCorto, tx);

      // Lista blanca: exactamente estos campos, ni uno más
      expect(Object.keys(respuesta.json<object>()).sort()).toEqual(
        ['codigoCorto', 'creadoEn', 'estado', 'items', 'tipoEntrega', 'total'].sort(),
      );
      // Y por si un dato se colara dentro de otro campo: búsqueda en el texto crudo
      for (const [campo, valor] of Object.entries(DATOS_PRIVADOS)) {
        expect(respuesta.body, `se filtró ${campo}`).not.toContain(valor);
      }
      expect(respuesta.body).not.toContain('Ana');
      expect(respuesta.body).not.toContain('9998877');
    });
  });

  it('acepta el código en minúsculas y con espacios (escrito a mano)', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const { codigoCorto } = await crearPedidoDePrueba(tx);

      const respuesta = await consultar(` ${codigoCorto.toLowerCase()} `, tx);

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json<{ codigoCorto: string }>().codigoCorto).toBe(codigoCorto);
    });
  });

  it('404 PEDIDO_NO_ENCONTRADO si el código tiene buen formato pero no existe', async () => {
    const respuesta = await consultar('PED-ZZZZZ', db);

    expect(respuesta.statusCode).toBe(404);
    expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('PEDIDO_NO_ENCONTRADO');
  });

  it.each([
    ['formato imposible', 'PED-12345'],
    ['inyección SQL', "PED-AAAAA' OR '1'='1"],
    ['demasiado largo', 'PED-AAAAAAAAAAAAAAAAAAAA'],
  ])('400 VALIDACION: %s', async (_caso, codigo) => {
    const respuesta = await consultar(codigo, db);

    expect(respuesta.statusCode).toBe(400);
    expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('VALIDACION');
  });
});
