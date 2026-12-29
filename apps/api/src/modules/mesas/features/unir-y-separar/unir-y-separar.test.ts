/**
 * Pruebas de INTEGRACIÓN del slice #17 (unir-y-separar).
 */
import { eq, inArray } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { mesas, uniones } from '../../../../db/schema/mesas';
import { cerrarConexion, db } from '../../../../shared/db/cliente';
import {
  conSalon,
  mesaEnBD,
  tomarTurnoDelSalon,
  unirEnBD,
} from '../../../../shared/pruebas/mesas-de-prueba';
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

const unir = (pedir: Pedir, mesaIds: number[]) =>
  pedir({ method: 'POST', url: '/api/v1/admin/uniones', payload: { mesaIds } });
const separar = (pedir: Pedir, id: number) =>
  pedir({ method: 'DELETE', url: `/api/v1/admin/uniones/${id}` });

const DOS_MESAS = [
  { apodo: 'M2', capacidad: 4 },
  { apodo: 'M4', capacidad: 2 },
];

describe('POST /api/v1/admin/uniones', () => {
  it('une M2 (4) + M4 (2) en "M2-M4" con 6 puestos, LIBRE', async () => {
    await conSalon('OPERADOR', DOS_MESAS, async (tx, pedir, { M2, M4 }) => {
      const respuesta = await unir(pedir, [M4!.id, M2!.id]);

      expect(respuesta.statusCode).toBe(201);
      const unidad = respuesta.json<{ id: number }>();
      expect(unidad).toEqual({
        tipo: 'UNION',
        id: expect.any(Number) as unknown,
        nombre: 'M2-M4', // en el orden del salón, no en el de la petición
        capacidad: 6,
        estado: 'LIBRE',
        mesas: [
          { id: M2!.id, apodo: 'M2', capacidad: 4 },
          { id: M4!.id, apodo: 'M4', capacidad: 2 },
        ],
      });
      expect(await mesaEnBD(tx, M2!.id)).toMatchObject({ unionId: unidad.id, estado: 'LIBRE' });
      expect(await mesaEnBD(tx, M4!.id)).toMatchObject({ unionId: unidad.id, estado: 'LIBRE' });
    });
  });

  it.each(['OCUPADA', 'RESERVADA'] as const)(
    'no une una mesa %s → 409 MESA_NO_DISPONIBLE, sin crear nada',
    async (estado) => {
      await conSalon(
        'OPERADOR',
        [{ apodo: 'M2' }, { apodo: 'M4', estado }],
        async (tx, pedir, { M2, M4 }) => {
          const respuesta = await unir(pedir, [M2!.id, M4!.id]);

          expect(respuesta.statusCode).toBe(409);
          expect(respuesta.json()).toMatchObject({
            error: {
              codigo: 'MESA_NO_DISPONIBLE',
              mensaje: expect.stringContaining('M4') as unknown,
              detalles: { mesas: [M4!.id] },
            },
          });
          expect(await tx.select().from(uniones)).toEqual([]);
          expect((await mesaEnBD(tx, M2!.id))?.unionId).toBeNull();
        },
      );
    },
  );

  it('no une una mesa que ya está en otra unión (una mesa, una sola unión)', async () => {
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1' }, { apodo: 'M2' }, { apodo: 'M3' }],
      async (tx, pedir, { M1, M2, M3 }) => {
        const primera = await unirEnBD(tx, [M1!.id, M2!.id]);

        const respuesta = await unir(pedir, [M2!.id, M3!.id]);

        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({
          error: {
            codigo: 'MESA_NO_DISPONIBLE',
            mensaje: expect.stringContaining('ya está unida') as unknown,
          },
        });
        expect((await mesaEnBD(tx, M2!.id))?.unionId).toBe(primera);
        expect((await mesaEnBD(tx, M3!.id))?.unionId).toBeNull();
      },
    );
  });

  it('una mesa retirada o inexistente → 404 MESA_NO_ENCONTRADA', async () => {
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1' }, { apodo: 'M2', activa: false }],
      async (_tx, pedir, { M1, M2 }) => {
        expect((await unir(pedir, [M1!.id, M2!.id])).statusCode).toBe(404);
        expect((await unir(pedir, [M1!.id, 999_999])).statusCode).toBe(404);
      },
    );
  });

  it('valida la entrada: una sola mesa o repetidas → 400', async () => {
    await conSalon('OPERADOR', DOS_MESAS, async (_tx, pedir, { M2 }) => {
      expect((await unir(pedir, [M2!.id])).statusCode).toBe(400);
      expect((await unir(pedir, [M2!.id, M2!.id])).statusCode).toBe(400);
    });
  });
});

describe('DELETE /api/v1/admin/uniones/:id', () => {
  it('separa una unión LIBRE: las mesas vuelven sueltas y libres, y la unión desaparece', async () => {
    await conSalon('OPERADOR', DOS_MESAS, async (tx, pedir, { M2, M4 }) => {
      const unionId = await unirEnBD(tx, [M2!.id, M4!.id]);

      const respuesta = await separar(pedir, unionId);

      expect(respuesta.statusCode).toBe(204);
      expect(await mesaEnBD(tx, M2!.id)).toMatchObject({ unionId: null, estado: 'LIBRE' });
      expect(await mesaEnBD(tx, M4!.id)).toMatchObject({ unionId: null, estado: 'LIBRE' });
      expect(await tx.select().from(uniones).where(eq(uniones.id, unionId))).toEqual([]);
    });
  });

  it.each(['OCUPADA', 'RESERVADA'] as const)(
    'no separa una unión %s → 409 UNION_EN_USO (no se desarma la mesa de un grupo)',
    async (estado) => {
      await conSalon('OPERADOR', DOS_MESAS, async (tx, pedir, { M2, M4 }) => {
        const unionId = await unirEnBD(tx, [M2!.id, M4!.id], estado);

        const respuesta = await separar(pedir, unionId);

        expect(respuesta.statusCode).toBe(409);
        expect(respuesta.json()).toMatchObject({
          error: { codigo: 'UNION_EN_USO', detalles: { estadoActual: estado } },
        });
        expect((await mesaEnBD(tx, M2!.id))?.unionId).toBe(unionId);
      });
    },
  );

  it('una unión que ya no existe → 404 UNION_NO_ENCONTRADA', async () => {
    await conSalon('OPERADOR', [], async (_tx, pedir) => {
      const respuesta = await separar(pedir, 999_999);
      expect(respuesta.statusCode).toBe(404);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'UNION_NO_ENCONTRADA' } });
    });
  });

  it('separar y volver a unir con otra mesa funciona (las mesas quedan reutilizables)', async () => {
    await conSalon(
      'OPERADOR',
      [{ apodo: 'M1' }, { apodo: 'M2' }, { apodo: 'M3' }],
      async (_tx, pedir, { M1, M2, M3 }) => {
        const primera = (await unir(pedir, [M1!.id, M2!.id])).json<{ id: number }>();
        expect((await separar(pedir, primera.id)).statusCode).toBe(204);
        const segunda = await unir(pedir, [M2!.id, M3!.id]);
        expect(segunda.statusCode).toBe(201);
        expect(segunda.json()).toMatchObject({ nombre: 'M2-M3' });
      },
    );
  });
});

describe('permisos', () => {
  it('sin sesión → 401', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await comoUsuario(tx, null, async (pedir) => {
        expect((await unir(pedir, [1, 2])).statusCode).toBe(401);
        expect((await separar(pedir, 1)).statusCode).toBe(401);
      });
    });
  });
});

describe('Condición de carrera', () => {
  // Sin transacción desechable: dos peticiones simultáneas necesitan dos
  // conexiones reales. Las mesas y los usuarios se crean y se borran al final.
  it('dos dispositivos unen M2+M4 y M4+M5 A LA VEZ: solo uno lo logra y la M4 queda en una sola unión', async () => {
    const apodos = ['carrera-M2', 'carrera-M4', 'carrera-M5'];
    // Otro dominio a propósito: estos usuarios se guardan DE VERDAD mientras
    // dura la carrera, y otras pruebas cuentan "todos los @prueba.test"
    const emails = ['mesas-a@carrera.test', 'mesas-b@carrera.test'];
    const app = await construirApp({ db, reloj: () => new Date() });

    const limpiar = async () => {
      const filas = await db
        .select({ unionId: mesas.unionId })
        .from(mesas)
        .where(inArray(mesas.apodo, apodos));
      await db.update(mesas).set({ unionId: null }).where(inArray(mesas.apodo, apodos));
      const idsUnion = filas.flatMap((f) => (f.unionId === null ? [] : [f.unionId]));
      if (idsUnion.length > 0) await db.delete(uniones).where(inArray(uniones.id, idsUnion));
      await db.delete(mesas).where(inArray(mesas.apodo, apodos));
      for (const email of emails) await borrarUsuarioDePrueba(db, email);
    };

    // El turno del salón se toma en una transacción "guardiana" que dura toda
    // la prueba: las demás pruebas del salón esperan a que termine y limpie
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
          .returning({ id: mesas.id, apodo: mesas.apodo });
        const id = (apodo: string) => creadas.find((m) => m.apodo === apodo)!.id;
        const [paseA, paseB] = [
          await iniciarSesion(app, await crearUsuarioDePrueba(db, 'OPERADOR', emails[0])),
          await iniciarSesion(app, await crearUsuarioDePrueba(db, 'OPERADOR', emails[1])),
        ];

        const pedir = () =>
          Promise.all([
            app.inject({
              method: 'POST',
              url: '/api/v1/admin/uniones',
              cookies: paseA,
              payload: { mesaIds: [id('carrera-M2'), id('carrera-M4')] },
            }),
            app.inject({
              method: 'POST',
              url: '/api/v1/admin/uniones',
              cookies: paseB,
              payload: { mesaIds: [id('carrera-M4'), id('carrera-M5')] },
            }),
          ]);

        // Para que la carrera ocurra SIEMPRE (y no según la suerte): una tercera
        // conexión bloquea las tres mesas, las dos peticiones arrancan y quedan
        // esperando, y solo entonces se sueltan. Sin el FOR UPDATE del slice,
        // ambas leerían "la M4 está suelta" sin esperar y las dos la unirían.
        let enCurso: ReturnType<typeof pedir> | undefined;
        await db.transaction(async (bloqueo) => {
          await bloqueo
            .select({ id: mesas.id })
            .from(mesas)
            .where(inArray(mesas.apodo, apodos))
            .for('update');
          enCurso = pedir();
          await new Promise((listo) => setTimeout(listo, 300));
        });
        const respuestas = await enCurso!;

        expect(respuestas.map((r) => r.statusCode).sort()).toEqual([201, 409]);
        const perdedora = respuestas.find((r) => r.statusCode === 409)!;
        expect(perdedora.json()).toMatchObject({ error: { codigo: 'MESA_NO_DISPONIBLE' } });

        // La M4 está en UNA unión, y esa unión es la de la petición ganadora
        const ganadora = respuestas.find((r) => r.statusCode === 201)!.json<{ id: number }>();
        const filas = await db
          .select({ apodo: mesas.apodo, unionId: mesas.unionId })
          .from(mesas)
          .where(inArray(mesas.apodo, apodos));
        expect(filas.find((f) => f.apodo === 'carrera-M4')?.unionId).toBe(ganadora.id);
        expect(filas.filter((f) => f.unionId !== null)).toHaveLength(2);
      } finally {
        await limpiar();
      }
    }
  });
});
