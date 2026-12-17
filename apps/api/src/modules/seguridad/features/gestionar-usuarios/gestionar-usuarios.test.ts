/**
 * Pruebas de INTEGRACIÓN del slice #12 (gestionar-usuarios). Cada prueba
 * corre como un ADMIN real dentro de una transacción desechable, salvo la de
 * concurrencia, que necesita dos conexiones de verdad.
 */
import { eq, inArray } from 'drizzle-orm';
import type { LightMyRequestResponse } from 'fastify';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { usuariosAdmin } from '../../../../db/schema/seguridad';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import {
  type Credenciales,
  crearUsuarioDePrueba,
  iniciarSesion,
} from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

const reloj = () => new Date('2026-12-15T08:00:00-05:00');
const FRASE = 'pollo asado con papas';

afterAll(async () => {
  await cerrarConexion();
});

type App = Awaited<ReturnType<typeof construirApp>>;

interface Contexto {
  tx: BaseDeDatos;
  app: App;
  /** Peticiones como el ADMIN que gestiona. */
  comoAdmin: (
    metodo: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    cuerpo?: object,
  ) => Promise<LightMyRequestResponse>;
  idDe: (email: string) => Promise<string>;
  admin: Credenciales;
  operador: Credenciales;
}

async function escenario(prueba: (c: Contexto) => Promise<void>) {
  await enTransaccionDesechable(db, async (tx) => {
    const admin = await crearUsuarioDePrueba(tx, 'ADMIN');
    const operador = await crearUsuarioDePrueba(tx, 'OPERADOR');
    const app = await construirApp({ db: tx, reloj });
    try {
      const cookies = await iniciarSesion(app, admin);
      await prueba({
        tx,
        app,
        admin,
        operador,
        comoAdmin: (method, url, payload) => app.inject({ method, url, cookies, payload }),
        idDe: async (email) => {
          const [u] = await tx
            .select({ id: usuariosAdmin.id })
            .from(usuariosAdmin)
            .where(eq(usuariosAdmin.email, email));
          return u!.id;
        },
      });
    } finally {
      await app.close();
    }
  });
}

const estadoDelPase = async (app: App, cookies: { sesion: string }) =>
  (await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies })).statusCode;

describe('GET /api/v1/admin/usuarios', () => {
  it('lista el equipo: activos primero, sin hash ni versión de sesión', async () => {
    await escenario(async ({ comoAdmin, tx }) => {
      await crearUsuarioDePrueba(tx, 'OPERADOR', 'antiguo@prueba.test');
      await tx
        .update(usuariosAdmin)
        .set({ activo: false })
        .where(eq(usuariosAdmin.email, 'antiguo@prueba.test'));

      const respuesta = await comoAdmin('GET', '/api/v1/admin/usuarios');

      expect(respuesta.statusCode).toBe(200);
      const lista = respuesta.json<Record<string, unknown>[]>();
      const deLaPrueba = lista.filter((u) => String(u.email).endsWith('@prueba.test'));
      expect(deLaPrueba.map((u) => [u.email, u.activo])).toEqual([
        ['admin@prueba.test', true],
        ['operador@prueba.test', true],
        ['antiguo@prueba.test', false],
      ]);
      expect(Object.keys(deLaPrueba[0]!).sort()).toEqual(
        ['activo', 'creadoEn', 'email', 'id', 'rol'].sort(),
      );
      expect(respuesta.body).not.toMatch(/argon2|passwordHash|versionSesion/);
    });
  });
});

describe('POST /api/v1/admin/usuarios', () => {
  it('crea al empleado (201) y puede iniciar sesión con su contraseña inicial', async () => {
    await escenario(async ({ app, comoAdmin }) => {
      const respuesta = await comoAdmin('POST', '/api/v1/admin/usuarios', {
        email: ' Mesero@Prueba.TEST ',
        rol: 'OPERADOR',
        contrasena: FRASE,
      });

      expect(respuesta.statusCode).toBe(201);
      expect(respuesta.json()).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
        email: 'mesero@prueba.test',
        rol: 'OPERADOR',
        activo: true,
        creadoEn: expect.any(String) as unknown,
      });
      const cookies = await iniciarSesion(app, { email: 'mesero@prueba.test', contrasena: FRASE });
      expect(await estadoDelPase(app, cookies)).toBe(200);
    });
  });

  it('la contraseña se guarda como hash Argon2id, nunca en texto plano', async () => {
    await escenario(async ({ comoAdmin, tx }) => {
      await comoAdmin('POST', '/api/v1/admin/usuarios', {
        email: 'cocina@prueba.test',
        rol: 'OPERADOR',
        contrasena: FRASE,
      });

      const [fila] = await tx
        .select({ hash: usuariosAdmin.passwordHash })
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.email, 'cocina@prueba.test'));
      expect(fila!.hash).toMatch(/^\$argon2id\$/);
      expect(fila!.hash).not.toContain(FRASE);
    });
  });

  it('email ya usado (aunque cambien las mayúsculas) → 409 EMAIL_EN_USO', async () => {
    await escenario(async ({ comoAdmin }) => {
      const respuesta = await comoAdmin('POST', '/api/v1/admin/usuarios', {
        email: 'OPERADOR@prueba.test',
        rol: 'ADMIN',
        contrasena: FRASE,
      });

      expect(respuesta.statusCode).toBe(409);
      expect(respuesta.json()).toMatchObject({
        error: { codigo: 'EMAIL_EN_USO', detalles: { campo: 'email' } },
      });
    });
  });

  it('contraseña corta → 400 y no se crea nada', async () => {
    await escenario(async ({ comoAdmin, tx }) => {
      const respuesta = await comoAdmin('POST', '/api/v1/admin/usuarios', {
        email: 'corta@prueba.test',
        rol: 'OPERADOR',
        contrasena: 'Clave123!',
      });

      expect(respuesta.statusCode).toBe(400);
      const filas = await tx
        .select()
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.email, 'corta@prueba.test'));
      expect(filas).toEqual([]);
    });
  });
});

describe('PATCH /api/v1/admin/usuarios/:id', () => {
  it('desactivar: sus pases mueren y NO reviven al reactivarlo', async () => {
    await escenario(async ({ app, comoAdmin, idDe, operador }) => {
      const paseDelOperador = await iniciarSesion(app, operador);
      const id = await idDe(operador.email);

      const desactivar = await comoAdmin('PATCH', `/api/v1/admin/usuarios/${id}`, {
        activo: false,
      });
      expect(desactivar.statusCode).toBe(200);
      expect(desactivar.json()).toMatchObject({ activo: false });
      expect(await estadoDelPase(app, paseDelOperador)).toBe(401);

      await comoAdmin('PATCH', `/api/v1/admin/usuarios/${id}`, { activo: true });

      // Reactivado: el pase viejo sigue muerto, pero puede volver a entrar
      expect(await estadoDelPase(app, paseDelOperador)).toBe(401);
      expect(await estadoDelPase(app, await iniciarSesion(app, operador))).toBe(200);
    });
  });

  it('cambiar el rol aplica al instante y NO cierra su sesión', async () => {
    await escenario(async ({ app, comoAdmin, idDe, operador }) => {
      const cookies = await iniciarSesion(app, operador);

      const respuesta = await comoAdmin(
        'PATCH',
        `/api/v1/admin/usuarios/${await idDe(operador.email)}`,
        { rol: 'ADMIN' },
      );

      expect(respuesta.json()).toMatchObject({ rol: 'ADMIN', activo: true });
      const quienSoy = await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies });
      expect(quienSoy.statusCode).toBe(200);
      expect(quienSoy.json()).toMatchObject({ rol: 'ADMIN' });
    });
  });

  it.each([
    ['quitarse el rol', { rol: 'OPERADOR' }],
    ['desactivarse', { activo: false }],
  ])('nadie puede modificarse a sí mismo (%s) → 409', async (_caso, cambio) => {
    await escenario(async ({ app, comoAdmin, idDe, admin, tx }) => {
      const respuesta = await comoAdmin(
        'PATCH',
        `/api/v1/admin/usuarios/${await idDe(admin.email)}`,
        cambio,
      );

      expect(respuesta.statusCode).toBe(409);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'NO_PUEDES_MODIFICARTE' } });
      const [yo] = await tx
        .select()
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.email, admin.email));
      expect(yo).toMatchObject({ rol: 'ADMIN', activo: true, versionSesion: 0 });
      expect(await estadoDelPase(app, await iniciarSesion(app, admin))).toBe(200);
    });
  });

  it.each([
    ['id inexistente', 404, '00000000-0000-4000-8000-000000000000', { activo: false }],
    ['id que no es uuid', 400, 'abc', { activo: false }],
    ['intentar cambiar el email', 400, null, { email: 'otro@prueba.test' }],
    ['cuerpo vacío', 400, null, {}],
  ] as const)('%s → %i', async (_caso, esperado, idFijo, cuerpo) => {
    await escenario(async ({ comoAdmin, idDe, operador }) => {
      const id = idFijo ?? (await idDe(operador.email));
      const respuesta = await comoAdmin('PATCH', `/api/v1/admin/usuarios/${id}`, cuerpo);
      expect(respuesta.statusCode).toBe(esperado);
    });
  });
});

describe('PUT /api/v1/admin/usuarios/:id/contrasena', () => {
  it('restablece: la nueva sirve, la vieja no, y sus pases anteriores mueren', async () => {
    await escenario(async ({ app, comoAdmin, idDe, operador }) => {
      const paseViejo = await iniciarSesion(app, operador);
      const nueva = 'arepa con queso y cafe';

      const respuesta = await comoAdmin(
        'PUT',
        `/api/v1/admin/usuarios/${await idDe(operador.email)}/contrasena`,
        { contrasena: nueva },
      );

      expect(respuesta.statusCode).toBe(204);
      expect(await estadoDelPase(app, paseViejo)).toBe(401);
      const conLaVieja = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: operador,
      });
      expect(conLaVieja.statusCode).toBe(401);
      const conLaNueva = await iniciarSesion(app, { email: operador.email, contrasena: nueva });
      expect(await estadoDelPase(app, conLaNueva)).toBe(200);
    });
  });

  it('la propia → 409 (cambiar la tuya debe pedir la actual)', async () => {
    await escenario(async ({ comoAdmin, idDe, admin }) => {
      const respuesta = await comoAdmin(
        'PUT',
        `/api/v1/admin/usuarios/${await idDe(admin.email)}/contrasena`,
        { contrasena: FRASE },
      );
      expect(respuesta.statusCode).toBe(409);
    });
  });

  it('inexistente → 404; contraseña corta → 400', async () => {
    await escenario(async ({ comoAdmin, idDe, operador }) => {
      const inexistente = await comoAdmin(
        'PUT',
        '/api/v1/admin/usuarios/00000000-0000-4000-8000-000000000000/contrasena',
        { contrasena: FRASE },
      );
      const corta = await comoAdmin(
        'PUT',
        `/api/v1/admin/usuarios/${await idDe(operador.email)}/contrasena`,
        { contrasena: 'corta' },
      );
      expect(inexistente.statusCode).toBe(404);
      expect(corta.statusCode).toBe(400);
    });
  });
});

describe('Condición de carrera', () => {
  // Sin transacción desechable: dos peticiones simultáneas necesitan dos
  // conexiones reales. Los usuarios se crean y se borran al final.
  it('dos ADMIN se quitan el rol mutuamente A LA VEZ: solo uno lo logra', async () => {
    const emails = ['carrera-a@prueba.test', 'carrera-b@prueba.test'] as const;
    const app = await construirApp({ db, reloj });
    try {
      await db.delete(usuariosAdmin).where(inArray(usuariosAdmin.email, [...emails]));
      const [a, b] = [
        await crearUsuarioDePrueba(db, 'ADMIN', emails[0]),
        await crearUsuarioDePrueba(db, 'ADMIN', emails[1]),
      ];
      const ids = await db
        .select({ id: usuariosAdmin.id, email: usuariosAdmin.email })
        .from(usuariosAdmin)
        .where(inArray(usuariosAdmin.email, [...emails]));
      const idDe = (email: string) => ids.find((u) => u.email === email)!.id;
      const [paseA, paseB] = [await iniciarSesion(app, a), await iniciarSesion(app, b)];

      const pedir = () =>
        Promise.all([
          app.inject({
            method: 'PATCH',
            url: `/api/v1/admin/usuarios/${idDe(b.email)}`,
            cookies: paseA,
            payload: { rol: 'OPERADOR' },
          }),
          app.inject({
            method: 'PATCH',
            url: `/api/v1/admin/usuarios/${idDe(a.email)}`,
            cookies: paseB,
            payload: { rol: 'OPERADOR' },
          }),
        ]);

      // Para que la carrera ocurra SIEMPRE (y no según la suerte): una tercera
      // conexión bloquea las dos filas, las dos peticiones arrancan y quedan
      // esperando, y solo entonces se sueltan. Sin el FOR UPDATE del slice,
      // ambas leerían "sigo siendo ADMIN" sin esperar y ganarían las dos.
      let enCurso: ReturnType<typeof pedir> | undefined;
      await db.transaction(async (bloqueo) => {
        await bloqueo
          .select({ id: usuariosAdmin.id })
          .from(usuariosAdmin)
          .where(inArray(usuariosAdmin.email, [...emails]))
          .for('update');
        enCurso = pedir();
        await new Promise((listo) => setTimeout(listo, 300));
      });
      const respuestas = await enCurso!;

      expect(respuestas.map((r) => r.statusCode).sort()).toEqual([200, 403]);
      const roles = await db
        .select({ rol: usuariosAdmin.rol })
        .from(usuariosAdmin)
        .where(inArray(usuariosAdmin.email, [...emails]));
      expect(roles.map((r) => r.rol).sort()).toEqual(['ADMIN', 'OPERADOR']);
    } finally {
      await db.delete(usuariosAdmin).where(inArray(usuariosAdmin.email, [...emails]));
      await app.close();
    }
  });
});
