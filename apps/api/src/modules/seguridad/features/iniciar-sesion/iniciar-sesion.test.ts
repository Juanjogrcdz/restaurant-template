/**
 * Pruebas de INTEGRACIÓN del slice #11 y de las rutas de sesión.
 * Los usuarios se crean dentro de una transacción desechable.
 */
import { sesionSchema } from '@restaurante/shared';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { construirApp } from '../../../../app';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';
import {
  type Credenciales,
  crearUsuarioDePrueba,
  iniciarSesion,
} from '../../../../shared/pruebas/sesiones';
import type * as Contrasenas from '../../domain/contrasenas';

// Espía sobre la verificación REAL de contraseñas: cuenta las llamadas sin
// cambiar lo que hace (vi.mock se aplica antes de importar la app)
vi.mock('../../domain/contrasenas', async (original) => {
  const real = await original<typeof Contrasenas>();
  return { ...real, verificarContrasena: vi.fn(real.verificarContrasena) };
});
const { verificarContrasena } = await import('../../domain/contrasenas');

// Martes 15 de diciembre, 8:00 a. m. en Bogotá (zona del restaurante demo)
const OCHO_AM = () => new Date('2026-12-15T08:00:00-05:00');
const MEDIODIA = '2026-12-15T17:00:00.000Z'; // 12:00 p. m. en Bogotá

afterAll(async () => {
  await cerrarConexion();
});

/** Prepara usuarios y una app con el reloj indicado. */
async function escenario(
  prueba: (contexto: {
    tx: BaseDeDatos;
    admin: Credenciales;
    operador: Credenciales;
    app: Awaited<ReturnType<typeof construirApp>>;
  }) => Promise<void>,
  reloj = OCHO_AM,
) {
  await enTransaccionDesechable(db, async (tx) => {
    const admin = await crearUsuarioDePrueba(tx, 'ADMIN');
    const operador = await crearUsuarioDePrueba(tx, 'OPERADOR');
    const app = await construirApp({ db: tx, reloj });
    try {
      await prueba({ tx, admin, operador, app });
    } finally {
      await app.close();
    }
  });
}

const login = (app: Awaited<ReturnType<typeof construirApp>>, cuerpo: unknown) =>
  app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: cuerpo as object });

describe('POST /api/v1/auth/login', () => {
  it('con credenciales correctas responde la sesión y una cookie segura', async () => {
    await escenario(async ({ app, admin }) => {
      const respuesta = await login(app, admin);

      expect(respuesta.statusCode).toBe(200);
      expect(sesionSchema.parse(respuesta.json())).toEqual({
        email: admin.email,
        rol: 'ADMIN',
        venceEn: MEDIODIA, // 8 a. m. → vence a las 12 p. m. (hora de Bogotá)
      });

      const cookie = respuesta.cookies.find((c) => c.name === 'sesion')!;
      expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api' });
      expect(cookie.expires?.toISOString()).toBe(MEDIODIA);
      // El pase NO aparece en el cuerpo: solo viaja en la cookie HttpOnly
      expect(respuesta.body).not.toContain(cookie.value);
    });
  });

  it('el email no distingue mayúsculas ni espacios', async () => {
    await escenario(async ({ app, operador }) => {
      const respuesta = await login(app, {
        email: `  ${operador.email.toUpperCase()} `,
        contrasena: operador.contrasena,
      });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toMatchObject({ rol: 'OPERADOR' });
    });
  });

  it('contraseña incorrecta y email inexistente responden EXACTAMENTE igual (401, sin cookie)', async () => {
    await escenario(async ({ app, admin }) => {
      const malaContrasena = await login(app, { ...admin, contrasena: 'otra' });
      const emailInexistente = await login(app, { email: 'nadie@prueba.test', contrasena: 'x' });

      for (const respuesta of [malaContrasena, emailInexistente]) {
        expect(respuesta.statusCode).toBe(401);
        expect(respuesta.cookies).toEqual([]);
      }
      expect(emailInexistente.body).toBe(malaContrasena.body);
      expect(malaContrasena.json()).toEqual({
        error: { codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Email o contraseña incorrectos.' },
      });
    });
  });

  it('con un email inexistente IGUAL verifica una contraseña (mismo tiempo de respuesta)', async () => {
    await escenario(async ({ app }) => {
      vi.mocked(verificarContrasena).mockClear();

      await login(app, { email: 'nadie@prueba.test', contrasena: 'x' });

      // Sin esto, responder "sin revisar nada" sería mucho más rápido y
      // delataría qué emails NO tienen cuenta (ataque por tiempo)
      expect(verificarContrasena).toHaveBeenCalledOnce();
      expect(vi.mocked(verificarContrasena).mock.calls[0]![0]).toMatch(/^\$argon2id\$/);
    });
  });

  it('datos con formato inválido → 400 (sin consultar la base de datos)', async () => {
    await escenario(async ({ app }) => {
      const respuesta = await login(app, { email: 'no-es-email', contrasena: '' });

      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'VALIDACION' } });
    });
  });

  it('al 6.º intento en 15 minutos responde 429, aunque la contraseña sea correcta', async () => {
    await escenario(async ({ app, admin }) => {
      for (let i = 0; i < 5; i++) {
        expect((await login(app, { ...admin, contrasena: 'mala' })).statusCode).toBe(401);
      }
      const sexto = await login(app, admin);

      expect(sexto.statusCode).toBe(429);
      expect(sexto.json()).toMatchObject({ error: { codigo: 'DEMASIADAS_SOLICITUDES' } });
      expect(sexto.cookies).toEqual([]);
    });
  });
});

describe('GET /api/v1/auth/sesion', () => {
  it('con la cookie devuelve quién es y hasta cuándo', async () => {
    await escenario(async ({ app, operador }) => {
      const cookies = await iniciarSesion(app, operador);

      const respuesta = await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toEqual({
        email: operador.email,
        rol: 'OPERADOR',
        venceEn: MEDIODIA,
      });
    });
  });

  it('sin cookie → 401 SIN_SESION', async () => {
    await escenario(async ({ app }) => {
      const respuesta = await app.inject({ method: 'GET', url: '/api/v1/auth/sesion' });

      expect(respuesta.statusCode).toBe(401);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'SIN_SESION' } });
    });
  });

  it('al pasar las 12:00 p. m. la sesión de la mañana ya no vale', async () => {
    let ahora = OCHO_AM();
    await escenario(
      async ({ app, admin }) => {
        const cookies = await iniciarSesion(app, admin);

        ahora = new Date('2026-12-15T11:59:00-05:00');
        const antes = await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies });
        // El pase vale HASTA el segundo de su vencimiento, inclusive (así lo
        // define fast-jwt); el navegador, además, borra la cookie a las 12:00
        ahora = new Date('2026-12-15T12:00:01-05:00');
        const despues = await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies });

        expect(antes.statusCode).toBe(200);
        expect(despues.statusCode).toBe(401);
      },
      () => ahora,
    );
  });
});

describe('Pases falsificados o fuera de lugar', () => {
  /** Partes de un JWT: encabezado.datos.firma (cada una en base64url). */
  const partes = (jwt: string) => jwt.split('.') as [string, string, string];
  const base64url = (objeto: unknown) => Buffer.from(JSON.stringify(objeto)).toString('base64url');

  it('cambiar el rol dentro del pase (OPERADOR → ADMIN) rompe la firma → 401', async () => {
    await escenario(async ({ app, operador }) => {
      const { sesion } = await iniciarSesion(app, operador);
      const [encabezado, datos, firma] = partes(sesion);
      const datosAlterados = {
        ...(JSON.parse(Buffer.from(datos, 'base64url').toString()) as object),
        rol: 'ADMIN',
      };

      const respuesta = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/sesion',
        cookies: { sesion: `${encabezado}.${base64url(datosAlterados)}.${firma}` },
      });

      expect(respuesta.statusCode).toBe(401);
    });
  });

  it('un pase sin firma (alg "none") → 401', async () => {
    await escenario(async ({ app }) => {
      const sinFirma = [
        base64url({ alg: 'none', typ: 'JWT' }),
        base64url({ sub: 'x', email: 'a@b.co', rol: 'ADMIN', exp: 9_999_999_999 }),
        '',
      ].join('.');

      const respuesta = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/sesion',
        cookies: { sesion: sinFirma },
      });

      expect(respuesta.statusCode).toBe(401);
    });
  });

  it('el pase en el encabezado Authorization (en vez de la cookie) no se acepta', async () => {
    await escenario(async ({ app, admin }) => {
      const { sesion } = await iniciarSesion(app, admin);

      const respuesta = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/sesion',
        headers: { authorization: `Bearer ${sesion}` },
      });

      expect(respuesta.statusCode).toBe(401);
    });
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('borra la cookie (misma ruta /api, vencida en el pasado)', async () => {
    await escenario(async ({ app, admin }) => {
      const cookies = await iniciarSesion(app, admin);

      const respuesta = await app.inject({ method: 'POST', url: '/api/v1/auth/logout', cookies });

      expect(respuesta.statusCode).toBe(204);
      const borrada = respuesta.cookies.find((c) => c.name === 'sesion')!;
      expect(borrada).toMatchObject({ value: '', path: '/api', httpOnly: true });
      expect(borrada.expires!.getTime()).toBeLessThan(Date.now());
    });
  });
});
