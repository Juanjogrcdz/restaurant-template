/**
 * Pruebas de INTEGRACIÓN del slice #15 (ver-salon).
 */
import { afterAll, describe, expect, it } from 'vitest';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import { prepararSalon, unirEnBD } from '../../../../shared/pruebas/mesas-de-prueba';
import { comoUsuario } from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

const verSalon = { method: 'GET', url: '/api/v1/admin/salon' } as const;

describe('GET /api/v1/admin/salon', () => {
  it('muestra mesas sueltas y uniones en el orden del salón, sin las retiradas', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const { M2, M4 } = await prepararSalon(tx, [
        { apodo: 'M1', capacidad: 2, estado: 'OCUPADA' },
        { apodo: 'M2', capacidad: 4 },
        { apodo: 'M3', capacidad: 4, activa: false },
        { apodo: 'M4', capacidad: 2 },
        { apodo: 'Barra', capacidad: 1 },
      ]);
      const unionId = await unirEnBD(tx, [M2!.id, M4!.id], 'RESERVADA');

      await comoUsuario(tx, 'OPERADOR', async (pedir) => {
        const respuesta = await pedir(verSalon);

        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.json()).toEqual({
          unidades: [
            expect.objectContaining({
              tipo: 'MESA',
              nombre: 'M1',
              capacidad: 2,
              estado: 'OCUPADA',
            }),
            {
              tipo: 'UNION',
              id: unionId,
              nombre: 'M2-M4',
              capacidad: 6,
              estado: 'RESERVADA',
              mesas: [
                { id: M2!.id, apodo: 'M2', capacidad: 4 },
                { id: M4!.id, apodo: 'M4', capacidad: 2 },
              ],
            },
            expect.objectContaining({
              tipo: 'MESA',
              nombre: 'Barra',
              capacidad: 1,
              estado: 'LIBRE',
            }),
          ],
          reservasDeHoy: [],
        });
      });
    });
  });

  it('un salón sin mesas responde una lista vacía', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await prepararSalon(tx, []);
      await comoUsuario(tx, 'ADMIN', async (pedir) => {
        expect((await pedir(verSalon)).json()).toEqual({ unidades: [], reservasDeHoy: [] });
      });
    });
  });

  it('sin sesión → 401', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await comoUsuario(tx, null, async (pedir) => {
        expect((await pedir(verSalon)).statusCode).toBe(401);
      });
    });
  });
});
