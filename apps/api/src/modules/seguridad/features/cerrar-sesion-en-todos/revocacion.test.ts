/**
 * REVOCACIÓN DE SESIONES (ADR-18): los casos que un pase autocontenido no
 * podía resolver. Cada prueba es un incidente real en miniatura.
 *
 * "Dispositivo A" y "dispositivo B" = dos inicios de sesión distintos del
 * mismo usuario (por ejemplo, el computador del restaurante y el celular).
 */
import { eq } from 'drizzle-orm';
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

afterAll(async () => {
  await cerrarConexion();
});

type App = Awaited<ReturnType<typeof construirApp>>;
type Cookies = { sesion: string };

async function escenario(
  prueba: (contexto: { tx: BaseDeDatos; app: App; admin: Credenciales }) => Promise<void>,
) {
  await enTransaccionDesechable(db, async (tx) => {
    const admin = await crearUsuarioDePrueba(tx, 'ADMIN');
    const app = await construirApp({ db: tx, reloj });
    try {
      await prueba({ tx, app, admin });
    } finally {
      await app.close();
    }
  });
}

/** Código HTTP de "¿quién soy?" con esa cookie: 200 = el pase sirve. */
const estadoDelPase = async (app: App, cookies: Cookies | Record<string, never>) =>
  (await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies })).statusCode;

const cerrarEnTodos = (app: App, cookies: Cookies | Record<string, never>) =>
  app.inject({ method: 'POST', url: '/api/v1/auth/logout/todos', cookies });

const cambiarUsuario = (
  tx: BaseDeDatos,
  email: string,
  cambios: Partial<typeof usuariosAdmin.$inferInsert>,
) => tx.update(usuariosAdmin).set(cambios).where(eq(usuariosAdmin.email, email));

describe('POST /api/v1/auth/logout/todos', () => {
  it('invalida TODOS los pases del usuario, incluida una copia robada', async () => {
    await escenario(async ({ app, admin }) => {
      const dispositivoA = await iniciarSesion(app, admin);
      const dispositivoB = await iniciarSesion(app, admin);
      const copiaRobada = { ...dispositivoA };

      const respuesta = await cerrarEnTodos(app, dispositivoA);

      expect(respuesta.statusCode).toBe(204);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      const cookie = respuesta.cookies.find((c) => c.name === 'sesion');
      expect(cookie).toMatchObject({ value: '', path: '/api' });
      expect(await estadoDelPase(app, dispositivoA)).toBe(401);
      expect(await estadoDelPase(app, dispositivoB)).toBe(401);
      expect(await estadoDelPase(app, copiaRobada)).toBe(401);
    });
  });

  it('volver a iniciar sesión funciona, pero NO revive los pases viejos', async () => {
    await escenario(async ({ app, admin }) => {
      const viejo = await iniciarSesion(app, admin);
      await cerrarEnTodos(app, viejo);

      const nuevo = await iniciarSesion(app, admin);

      expect(await estadoDelPase(app, nuevo)).toBe(200);
      expect(await estadoDelPase(app, viejo)).toBe(401);
    });
  });

  it('solo afecta a ese usuario: los demás siguen trabajando', async () => {
    await escenario(async ({ tx, app, admin }) => {
      const operador = await iniciarSesion(app, await crearUsuarioDePrueba(tx, 'OPERADOR'));

      await cerrarEnTodos(app, await iniciarSesion(app, admin));

      expect(await estadoDelPase(app, operador)).toBe(200);
    });
  });

  it('sin sesión → 401 (nadie puede cerrar las sesiones de otro)', async () => {
    await escenario(async ({ app }) => {
      const respuesta = await cerrarEnTodos(app, {});
      expect(respuesta.statusCode).toBe(401);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'SIN_SESION' } });
    });
  });
});

describe('POST /api/v1/auth/logout (solo este dispositivo)', () => {
  it('no saca al usuario de sus otros dispositivos', async () => {
    await escenario(async ({ app, admin }) => {
      const dispositivoA = await iniciarSesion(app, admin);
      const dispositivoB = await iniciarSesion(app, admin);

      await app.inject({ method: 'POST', url: '/api/v1/auth/logout', cookies: dispositivoA });

      expect(await estadoDelPase(app, dispositivoB)).toBe(200);
    });
  });
});

describe('Cuenta desactivada (activo = false)', () => {
  it('sus pases dejan de servir en la siguiente petición', async () => {
    await escenario(async ({ tx, app, admin }) => {
      const cookies = await iniciarSesion(app, admin);

      await cambiarUsuario(tx, admin.email, { activo: false });

      expect(await estadoDelPase(app, cookies)).toBe(401);
    });
  });

  it('con la contraseña correcta, el login responde 403 CUENTA_DESACTIVADA y sin cookie', async () => {
    await escenario(async ({ tx, app, admin }) => {
      await cambiarUsuario(tx, admin.email, { activo: false });

      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: admin,
      });

      expect(respuesta.statusCode).toBe(403);
      expect(respuesta.json()).toEqual({
        error: {
          codigo: 'CUENTA_DESACTIVADA',
          mensaje: 'Tu cuenta está desactivada. Habla con el administrador del restaurante.',
        },
      });
      expect(respuesta.cookies).toEqual([]);
    });
  });

  it('con la contraseña INCORRECTA no se revela que la cuenta existe (401 normal)', async () => {
    await escenario(async ({ tx, app, admin }) => {
      await cambiarUsuario(tx, admin.email, { activo: false });

      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { ...admin, contrasena: 'no-es-esta-123' },
      });

      expect(respuesta.statusCode).toBe(401);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'CREDENCIALES_INVALIDAS' } });
    });
  });

  it('reactivada, puede volver a entrar', async () => {
    await escenario(async ({ tx, app, admin }) => {
      await cambiarUsuario(tx, admin.email, { activo: false });
      await cambiarUsuario(tx, admin.email, { activo: true });

      expect(await estadoDelPase(app, await iniciarSesion(app, admin))).toBe(200);
    });
  });
});

describe('La base de datos manda sobre lo que dice el pase', () => {
  it('un cambio de rol aplica en la siguiente petición, sin volver a iniciar sesión', async () => {
    await escenario(async ({ tx, app, admin }) => {
      const cookies = await iniciarSesion(app, admin);
      const crearCategoria = () =>
        app.inject({
          method: 'POST',
          url: '/api/v1/admin/categorias',
          cookies,
          payload: { nombre: 'Prueba de rol' },
        });

      await cambiarUsuario(tx, admin.email, { rol: 'OPERADOR' });

      expect((await crearCategoria()).statusCode).toBe(403);
      const quienSoy = await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies });
      expect(quienSoy.json()).toMatchObject({ rol: 'OPERADOR' });
    });
  });

  it('un usuario borrado → 401', async () => {
    await escenario(async ({ tx, app, admin }) => {
      const cookies = await iniciarSesion(app, admin);

      await tx.delete(usuariosAdmin).where(eq(usuariosAdmin.email, admin.email));

      expect(await estadoDelPase(app, cookies)).toBe(401);
    });
  });

  it('un pase bien firmado pero SIN versión (emitido antes de este cambio) → 401', async () => {
    await escenario(async ({ tx, app, admin }) => {
      const [usuario] = await tx
        .select()
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.email, admin.email));
      const { ver: _sinVersion, ...paseAntiguo } = {
        sub: usuario!.id,
        email: usuario!.email,
        rol: usuario!.rol,
        exp: Math.floor(reloj().getTime() / 1000) + 3600,
        ver: 0,
      };
      const sesion = app.jwt.sign(paseAntiguo as never, { clockTimestamp: reloj().getTime() });

      expect(await estadoDelPase(app, { sesion })).toBe(401);
    });
  });
});
