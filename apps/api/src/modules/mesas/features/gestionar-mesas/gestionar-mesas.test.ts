/**
 * Pruebas de INTEGRACIÓN del slice #14 (gestionar-mesas).
 */
import { afterAll, describe, expect, it } from 'vitest';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { conSalon, mesaEnBD, unirEnBD } from '../../../../shared/pruebas/mesas-de-prueba';
import { comoUsuario, type Pedir } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

const crear = (pedir: Pedir, cuerpo: object) =>
  pedir({ method: 'POST', url: '/api/v1/admin/mesas', payload: cuerpo });
const editar = (pedir: Pedir, id: number, cuerpo: object) =>
  pedir({ method: 'PUT', url: `/api/v1/admin/mesas/${id}`, payload: cuerpo });

describe('POST /api/v1/admin/mesas', () => {
  it('crea la mesa al final del salón, libre y suelta', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1' }, { apodo: 'M2' }], async (_tx, pedir, _mesas) => {
      const respuesta = await crear(pedir, { apodo: ' Terraza 1 ', capacidad: 6 });

      expect(respuesta.statusCode).toBe(201);
      expect(respuesta.json()).toEqual({
        id: expect.any(Number) as unknown,
        apodo: 'Terraza 1',
        capacidad: 6,
        ordenVisual: 2,
        activa: true,
        estado: 'LIBRE',
        unionId: null,
      });
    });
  });

  it('el apodo es único sin distinguir mayúsculas: "m2" choca con "M2"', async () => {
    await conSalon('ADMIN', [{ apodo: 'M2' }], async (_tx, pedir, _mesas) => {
      const respuesta = await crear(pedir, { apodo: 'm2', capacidad: 2 });

      expect(respuesta.statusCode).toBe(409);
      expect(respuesta.json()).toMatchObject({
        error: { codigo: 'APODO_EN_USO', detalles: { campo: 'apodo' } },
      });
    });
  });

  it('valida la capacidad (1 a 30) y no acepta campos de más', async () => {
    await conSalon('ADMIN', [], async (_tx, pedir, _mesas) => {
      const cero = await crear(pedir, { apodo: 'X', capacidad: 0 });
      const estadoColado = await crear(pedir, { apodo: 'X', capacidad: 2, estado: 'OCUPADA' });
      expect(cero.statusCode).toBe(400);
      expect(estadoColado.statusCode).toBe(400);
    });
  });
});

describe('PUT /api/v1/admin/mesas/:id', () => {
  it('cambia apodo y capacidad', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1', capacidad: 2 }], async (_tx, pedir, { M1 }) => {
      const respuesta = await editar(pedir, M1!.id, { apodo: 'Ventana', capacidad: 3 });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toMatchObject({ apodo: 'Ventana', capacidad: 3, activa: true });
    });
  });

  it('renombrar a un apodo que ya existe → 409 APODO_EN_USO', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1' }, { apodo: 'M2' }], async (_tx, pedir, { M1 }) => {
      const respuesta = await editar(pedir, M1!.id, { apodo: 'M2', capacidad: 4 });
      expect(respuesta.statusCode).toBe(409);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'APODO_EN_USO' } });
    });
  });

  it('retira una mesa libre y suelta; reactivarla la devuelve', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1' }], async (tx, pedir, { M1 }) => {
      const retirar = await editar(pedir, M1!.id, { apodo: 'M1', capacidad: 4, activa: false });
      expect(retirar.statusCode).toBe(200);
      expect((await mesaEnBD(tx, M1!.id))?.activa).toBe(false);

      const reactivar = await editar(pedir, M1!.id, { apodo: 'M1', capacidad: 4, activa: true });
      expect(reactivar.statusCode).toBe(200);
      expect((await mesaEnBD(tx, M1!.id))?.activa).toBe(true);
    });
  });

  it.each(['OCUPADA', 'RESERVADA'] as const)(
    'no retira una mesa %s → 409 MESA_EN_USO',
    async (estado) => {
      await conSalon('ADMIN', [{ apodo: 'M1', estado }], async (tx, pedir, { M1 }) => {
        const respuesta = await editar(pedir, M1!.id, { apodo: 'M1', capacidad: 4, activa: false });

        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({ error: { codigo: 'MESA_EN_USO' } });
        expect((await mesaEnBD(tx, M1!.id))?.activa).toBe(true);
      });
    },
  );

  it('no retira una mesa unida → 409 MESA_EN_USO (hay que separarla primero)', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1' }, { apodo: 'M2' }], async (tx, pedir, { M1, M2 }) => {
      await unirEnBD(tx, [M1!.id, M2!.id]);

      const respuesta = await editar(pedir, M1!.id, { apodo: 'M1', capacidad: 4, activa: false });

      expect(respuesta.statusCode).toBe(409);
      expect(respuesta.json()).toMatchObject({
        error: { codigo: 'MESA_EN_USO', mensaje: expect.stringContaining('unida') as unknown },
      });
    });
  });

  it('una mesa ocupada sí se puede renombrar (solo retirarla está prohibido)', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1', estado: 'OCUPADA' }], async (_tx, pedir, { M1 }) => {
      const respuesta = await editar(pedir, M1!.id, { apodo: 'Ventana', capacidad: 4 });
      expect(respuesta.statusCode).toBe(200);
    });
  });

  it('mesa inexistente → 404; id mal formado → 400', async () => {
    await conSalon('ADMIN', [], async (_tx, pedir, _mesas) => {
      expect((await editar(pedir, 999_999, { apodo: 'X', capacidad: 2 })).statusCode).toBe(404);
      const malFormado = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/mesas/abc',
        payload: { apodo: 'X', capacidad: 2 },
      });
      expect(malFormado.statusCode).toBe(400);
    });
  });
});

describe('GET y PUT /api/v1/admin/mesas/orden', () => {
  it('reordena todas y la lista sale en el orden nuevo, con las retiradas incluidas', async () => {
    await conSalon(
      'ADMIN',
      [{ apodo: 'M1' }, { apodo: 'M2' }, { apodo: 'M3', activa: false }],
      async (_tx, pedir, { M1, M2, M3 }) => {
        const orden = await pedir({
          method: 'PUT',
          url: '/api/v1/admin/mesas/orden',
          payload: { ids: [M3!.id, M1!.id, M2!.id] },
        });
        const lista = await pedir({ method: 'GET', url: '/api/v1/admin/mesas' });

        expect(orden.statusCode).toBe(200);
        expect(lista.json<{ apodo: string }[]>().map((m) => m.apodo)).toEqual(['M3', 'M1', 'M2']);
      },
    );
  });

  it('un orden incompleto → 422 ORDEN_INCOMPLETO', async () => {
    await conSalon('ADMIN', [{ apodo: 'M1' }, { apodo: 'M2' }], async (_tx, pedir, { M1 }) => {
      const respuesta = await pedir({
        method: 'PUT',
        url: '/api/v1/admin/mesas/orden',
        payload: { ids: [M1!.id] },
      });
      expect(respuesta.statusCode).toBe(422);
    });
  });
});

describe('permisos', () => {
  it.each([
    ['GET', '/api/v1/admin/mesas'],
    ['POST', '/api/v1/admin/mesas'],
    ['PUT', '/api/v1/admin/mesas/1'],
    ['PUT', '/api/v1/admin/mesas/orden'],
  ] as const)('OPERADOR recibe 403 en %s %s; sin sesión, 401', async (method, url) => {
    await enTransaccionDesechable(db, async (tx) => {
      await comoUsuario(tx, 'OPERADOR', async (pedir) => {
        expect((await pedir({ method, url, payload: {} })).statusCode).toBe(403);
      });
      await comoUsuario(tx, null, async (pedir) => {
        expect((await pedir({ method, url, payload: {} })).statusCode).toBe(401);
      });
    });
  });
});
