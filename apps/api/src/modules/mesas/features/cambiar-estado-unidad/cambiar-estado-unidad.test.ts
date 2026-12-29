/**
 * Pruebas de INTEGRACIÓN del slice #16 (cambiar-estado-unidad).
 */
import { ESTADOS_MESA, puedeTransicionarMesa } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { mesas, uniones } from '../../../../db/schema/mesas';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { conSalon, mesaEnBD, unirEnBD } from '../../../../shared/pruebas/mesas-de-prueba';
import { comoUsuario, type Pedir } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

const cambiarMesa = (pedir: Pedir, id: number | string, cuerpo: object) =>
  pedir({ method: 'PATCH', url: `/api/v1/admin/mesas/${id}/estado`, payload: cuerpo });
const cambiarUnion = (pedir: Pedir, id: number, cuerpo: object) =>
  pedir({ method: 'PATCH', url: `/api/v1/admin/uniones/${id}/estado`, payload: cuerpo });

const estadoDeUnion = async (tx: BaseDeDatos, id: number) =>
  (await tx.select({ estado: uniones.estado }).from(uniones).where(eq(uniones.id, id)))[0]?.estado;

const todasLasParejas = ESTADOS_MESA.flatMap((desde) =>
  ESTADOS_MESA.filter((hacia) => hacia !== desde).map(
    (hacia) => [desde, hacia, puedeTransicionarMesa(desde, hacia) ? 200 : 409] as const,
  ),
);

describe('PATCH /api/v1/admin/mesas/:id/estado', () => {
  it.each(todasLasParejas)('mesa %s → %s responde %i', async (desde, hacia, esperado) => {
    await conSalon('OPERADOR', [{ apodo: 'M1', estado: desde }], async (tx, pedir, { M1 }) => {
      const respuesta = await cambiarMesa(pedir, M1!.id, { desde, estado: hacia });

      expect(respuesta.statusCode).toBe(esperado);
      expect((await mesaEnBD(tx, M1!.id))?.estado).toBe(esperado === 200 ? hacia : desde);
      if (esperado === 409) {
        expect(respuesta.json()).toMatchObject({ error: { codigo: 'TRANSICION_INVALIDA' } });
      }
    });
  });

  it('responde la unidad actualizada', async () => {
    await conSalon('OPERADOR', [{ apodo: 'M1', capacidad: 2 }], async (_tx, pedir, { M1 }) => {
      const respuesta = await cambiarMesa(pedir, M1!.id, { desde: 'LIBRE', estado: 'OCUPADA' });
      expect(respuesta.json()).toEqual({
        tipo: 'MESA',
        id: M1!.id,
        nombre: 'M1',
        capacidad: 2,
        estado: 'OCUPADA',
        mesas: [{ id: M1!.id, apodo: 'M1', capacidad: 2 }],
      });
    });
  });

  it('si otro dispositivo la cambió primero → 409 MESA_DESACTUALIZADA con el estado real', async () => {
    // La anfitriona la ve LIBRE, pero otro dispositivo ya la RESERVÓ
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1', estado: 'RESERVADA' }],
      async (tx, pedir, { M1 }) => {
        const respuesta = await cambiarMesa(pedir, M1!.id, { desde: 'LIBRE', estado: 'OCUPADA' });

        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({
          error: { codigo: 'MESA_DESACTUALIZADA', detalles: { estadoActual: 'RESERVADA' } },
        });
        expect((await mesaEnBD(tx, M1!.id))?.estado).toBe('RESERVADA');
      },
    );
  });

  it('repetir un cambio ya hecho (doble toque) responde 200 sin cambiar nada', async () => {
    await conSalon('OPERADOR', [{ apodo: 'M1', estado: 'OCUPADA' }], async (_tx, pedir, { M1 }) => {
      const respuesta = await cambiarMesa(pedir, M1!.id, { desde: 'LIBRE', estado: 'OCUPADA' });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toMatchObject({ estado: 'OCUPADA' });
    });
  });

  it('una mesa unida no tiene estado propio → 409 MESA_UNIDA con el id de su unión', async () => {
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1' }, { apodo: 'M2' }],
      async (tx, pedir, { M1, M2 }) => {
        const unionId = await unirEnBD(tx, [M1!.id, M2!.id]);

        const respuesta = await cambiarMesa(pedir, M1!.id, { desde: 'LIBRE', estado: 'OCUPADA' });

        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({
          error: { codigo: 'MESA_UNIDA', detalles: { unionId } },
        });
        expect(await mesaEnBD(tx, M1!.id)).toMatchObject({ estado: 'LIBRE', unionId });
      },
    );
  });

  it('una mesa retirada o inexistente → 404', async () => {
    await conSalon('OPERADOR', [{ apodo: 'M1', activa: false }], async (_tx, pedir, { M1 }) => {
      const cambio = { desde: 'LIBRE', estado: 'OCUPADA' };
      expect((await cambiarMesa(pedir, M1!.id, cambio)).statusCode).toBe(404);
      expect((await cambiarMesa(pedir, 999_999, cambio)).statusCode).toBe(404);
      expect((await cambiarMesa(pedir, 'abc', cambio)).statusCode).toBe(400);
    });
  });
});

describe('defensa en profundidad (ADR-10, ADR-28)', () => {
  it('la base de datos rechaza que una mesa UNIDA tenga estado propio, aunque se salte la API', async () => {
    await conSalon(null, [{ apodo: 'M1' }, { apodo: 'M2' }], async (tx, _pedir, { M1, M2 }) => {
      await unirEnBD(tx, [M1!.id, M2!.id]);
      await expect(
        tx.transaction((sub) =>
          sub.update(mesas).set({ estado: 'OCUPADA' }).where(eq(mesas.id, M1!.id)),
        ),
      ).rejects.toThrow();
    });
  });
});

describe('PATCH /api/v1/admin/uniones/:id/estado', () => {
  it.each(todasLasParejas)('unión %s → %s responde %i', async (desde, hacia, esperado) => {
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1' }, { apodo: 'M2' }],
      async (tx, pedir, { M1, M2 }) => {
        const unionId = await unirEnBD(tx, [M1!.id, M2!.id], desde);

        const respuesta = await cambiarUnion(pedir, unionId, { desde, estado: hacia });

        expect(respuesta.statusCode).toBe(esperado);
        expect(await estadoDeUnion(tx, unionId)).toBe(esperado === 200 ? hacia : desde);
      },
    );
  });

  it('ocupar la unión ocupa la unidad entera ("M1-M2", con la suma de puestos)', async () => {
    await conSalon(
      'OPERADOR',
      [
        { apodo: 'M1', capacidad: 4 },
        { apodo: 'M2', capacidad: 2 },
      ],
      async (tx, pedir, { M1, M2 }) => {
        const unionId = await unirEnBD(tx, [M1!.id, M2!.id]);

        const respuesta = await cambiarUnion(pedir, unionId, { desde: 'LIBRE', estado: 'OCUPADA' });

        expect(respuesta.json()).toMatchObject({
          tipo: 'UNION',
          id: unionId,
          nombre: 'M1-M2',
          capacidad: 6,
          estado: 'OCUPADA',
        });
        // Las mesas siguen con su valor neutro (ADR-28)
        expect((await mesaEnBD(tx, M1!.id))?.estado).toBe('LIBRE');
      },
    );
  });

  it('desactualizada → 409 MESA_DESACTUALIZADA; doble toque → 200; inexistente → 404', async () => {
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1' }, { apodo: 'M2' }],
      async (tx, pedir, { M1, M2 }) => {
        const unionId = await unirEnBD(tx, [M1!.id, M2!.id], 'OCUPADA');

        const vieja = await cambiarUnion(pedir, unionId, { desde: 'LIBRE', estado: 'RESERVADA' });
        const doble = await cambiarUnion(pedir, unionId, { desde: 'LIBRE', estado: 'OCUPADA' });
        const fantasma = await cambiarUnion(pedir, 999_999, { desde: 'LIBRE', estado: 'OCUPADA' });

        expect(vieja.statusCode).toBe(409);
        expect(vieja.json()).toMatchObject({
          error: { codigo: 'MESA_DESACTUALIZADA', detalles: { estadoActual: 'OCUPADA' } },
        });
        expect(doble.statusCode).toBe(200);
        expect(fantasma.statusCode).toBe(404);
        expect(fantasma.json()).toMatchObject({ error: { codigo: 'UNION_NO_ENCONTRADA' } });
      },
    );
  });
});

describe('permisos', () => {
  it('sin sesión → 401 en ambas rutas', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await comoUsuario(tx, null, async (pedir) => {
        const cambio = { desde: 'LIBRE', estado: 'OCUPADA' };
        expect((await cambiarMesa(pedir, 1, cambio)).statusCode).toBe(401);
        expect((await cambiarUnion(pedir, 1, cambio)).statusCode).toBe(401);
      });
    });
  });
});
