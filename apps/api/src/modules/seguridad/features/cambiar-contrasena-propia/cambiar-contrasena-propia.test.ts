/**
 * SLICE #13 — cambiar MI contraseña. Casos con transacción desechable, salvo
 * la condición de carrera, que necesita dos conexiones de verdad.
 */
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { usuariosAdmin } from '../../../../db/schema/seguridad';
import { env } from '../../../../shared/config/env';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import {
  borrarUsuarioDePrueba,
  type Credenciales,
  crearUsuarioDePrueba,
  iniciarSesion,
} from '../../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

const reloj = () => new Date('2026-12-15T08:00:00-05:00');
const NUEVA = 'pollo asado con papas';

afterAll(async () => {
  await cerrarConexion();
});

type App = Awaited<ReturnType<typeof construirApp>>;
type Cookies = { sesion: string } | Record<string, never>;

async function escenario(
  prueba: (contexto: { tx: BaseDeDatos; app: App; persona: Credenciales }) => Promise<void>,
  rol: 'ADMIN' | 'OPERADOR' = 'ADMIN',
) {
  await enTransaccionDesechable(db, async (tx) => {
    const persona = await crearUsuarioDePrueba(tx, rol);
    const app = await construirApp({ db: tx, reloj });
    try {
      await prueba({ tx, app, persona });
    } finally {
      await app.close();
    }
  });
}

const cambiar = (app: App, cookies: Cookies, payload: Record<string, unknown>) =>
  app.inject({ method: 'PUT', url: '/api/v1/auth/contrasena', cookies, payload });

const estadoDelPase = async (app: App, cookies: Cookies) =>
  (await app.inject({ method: 'GET', url: '/api/v1/auth/sesion', cookies })).statusCode;

const intentarLogin = async (app: App, email: string, contrasena: string) =>
  (await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, contrasena } }))
    .statusCode;

/** El `exp` que viaja dentro del JWT (la parte del medio, en base64url). */
const venceDelPase = (pase: string) =>
  (JSON.parse(Buffer.from(pase.split('.')[1]!, 'base64url').toString()) as { exp: number }).exp;

const cookieDe = (respuesta: Awaited<ReturnType<typeof cambiar>>) =>
  respuesta.cookies.find((c) => c.name === 'sesion');

describe('PUT /api/v1/auth/contrasena', () => {
  it('cambia la contraseña: este dispositivo sigue dentro, los demás (y una copia robada) quedan fuera', async () => {
    await escenario(async ({ app, persona }) => {
      const esteDispositivo = await iniciarSesion(app, persona);
      const celular = await iniciarSesion(app, persona);
      const copiaRobada = { ...esteDispositivo };

      const respuesta = await cambiar(app, esteDispositivo, {
        actual: persona.contrasena,
        nueva: NUEVA,
      });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.headers['cache-control']).toBe('no-store');
      expect(respuesta.json()).toMatchObject({ email: persona.email, rol: 'ADMIN' });
      const paseNuevo = { sesion: cookieDe(respuesta)!.value };
      expect(await estadoDelPase(app, paseNuevo)).toBe(200);
      expect(await estadoDelPase(app, celular)).toBe(401);
      expect(await estadoDelPase(app, copiaRobada)).toBe(401);
      expect(await intentarLogin(app, persona.email, NUEVA)).toBe(200);
      expect(await intentarLogin(app, persona.email, persona.contrasena)).toBe(401);
    });
  });

  it('el pase nuevo vence a la MISMA hora: cambiar la contraseña no alarga la sesión', async () => {
    await escenario(async ({ app, persona }) => {
      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: persona,
      });
      const antes = login.cookies.find((c) => c.name === 'sesion')!;

      const respuesta = await cambiar(
        app,
        { sesion: antes.value },
        {
          actual: persona.contrasena,
          nueva: NUEVA,
        },
      );

      const despues = cookieDe(respuesta)!;
      expect(despues.expires).toEqual(antes.expires);
      // Y lo que manda de verdad: el vencimiento DENTRO del pase firmado
      expect(venceDelPase(despues.value)).toBe(venceDelPase(antes.value));
      expect(respuesta.json<{ venceEn: string }>().venceEn).toBe(
        login.json<{ venceEn: string }>().venceEn,
      );
      expect(despues).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api' });
    });
  });

  it('el OPERADOR también puede cambiar la suya', async () => {
    await escenario(async ({ app, persona }) => {
      const pase = await iniciarSesion(app, persona);
      const respuesta = await cambiar(app, pase, { actual: persona.contrasena, nueva: NUEVA });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toMatchObject({ rol: 'OPERADOR' });
    }, 'OPERADOR');
  });

  it('contraseña actual incorrecta: 400 (no 401) y nada cambia', async () => {
    await escenario(async ({ app, persona }) => {
      const pase = await iniciarSesion(app, persona);

      const respuesta = await cambiar(app, pase, { actual: 'no-es-la-mia', nueva: NUEVA });

      expect(respuesta.statusCode).toBe(400);
      expect(respuesta.json()).toMatchObject({ error: { codigo: 'CONTRASENA_ACTUAL_INCORRECTA' } });
      expect(cookieDe(respuesta)).toBeUndefined();
      expect(await estadoDelPase(app, pase)).toBe(200);
      expect(await intentarLogin(app, persona.email, persona.contrasena)).toBe(200);
    });
  });

  it('sin sesión: 401, aunque sepa la contraseña', async () => {
    await escenario(async ({ app, persona }) => {
      const respuesta = await cambiar(app, {}, { actual: persona.contrasena, nueva: NUEVA });
      expect(respuesta.statusCode).toBe(401);
    });
  });

  it('no sirve para cambiar la contraseña de OTRO usuario (campos de más → 400)', async () => {
    await escenario(async ({ tx, app, persona }) => {
      const otro = await crearUsuarioDePrueba(tx, 'OPERADOR', 'otro@prueba.test');
      const [fila] = await tx
        .select({ id: usuariosAdmin.id })
        .from(usuariosAdmin)
        .where(eq(usuariosAdmin.email, otro.email));
      const id = fila!.id;
      const pase = await iniciarSesion(app, persona);

      const respuesta = await cambiar(app, pase, {
        actual: persona.contrasena,
        nueva: NUEVA,
        id,
        email: otro.email,
      });

      expect(respuesta.statusCode).toBe(400);
      expect(await intentarLogin(app, otro.email, otro.contrasena)).toBe(200);
    });
  });

  it.each([
    ['nueva corta', { nueva: 'corta' }],
    ['nueva igual a la actual', {}],
    ['sin la actual', { actual: '' }],
  ])('valida: %s → 400', async (_caso, cambio) => {
    await escenario(async ({ app, persona }) => {
      const pase = await iniciarSesion(app, persona);
      const respuesta = await cambiar(app, pase, {
        actual: persona.contrasena,
        nueva: persona.contrasena,
        ...cambio,
      });
      expect(respuesta.statusCode).toBe(400);
      expect(await estadoDelPase(app, pase)).toBe(200);
    });
  });

  it('límite de intentos POR USUARIO: con una cookie robada no se puede probar sin fin', async () => {
    await escenario(async ({ tx, app, persona }) => {
      const otra = await crearUsuarioDePrueba(tx, 'OPERADOR', 'otra@prueba.test');
      const [pase, paseOtra] = [await iniciarSesion(app, persona), await iniciarSesion(app, otra)];

      for (let i = 0; i < env.LIMITE_INICIO_SESION_POR_15_MINUTOS; i++) {
        expect(
          (await cambiar(app, pase, { actual: `intento-${i}`, nueva: NUEVA })).statusCode,
        ).toBe(400);
      }
      // Ni siquiera con la correcta: el cupo se acabó
      const bloqueado = await cambiar(app, pase, { actual: persona.contrasena, nueva: NUEVA });
      expect(bloqueado.statusCode).toBe(429);
      // La compañera, desde el mismo computador (misma IP), no queda bloqueada
      const deOtra = await cambiar(app, paseOtra, { actual: otra.contrasena, nueva: NUEVA });
      expect(deOtra.statusCode).toBe(200);
    });
  });
});

describe('Condición de carrera', () => {
  it('dos cambios A LA VEZ con la misma contraseña actual: solo uno gana (409 para el otro)', async () => {
    const email = 'carrera-contrasena@prueba.test';
    const app = await construirApp({ db, reloj });
    try {
      await borrarUsuarioDePrueba(db, email);
      const persona = await crearUsuarioDePrueba(db, 'ADMIN', email);
      const [computador, celular] = [
        await iniciarSesion(app, persona),
        await iniciarSesion(app, persona),
      ];
      const pedir = () =>
        Promise.all([
          cambiar(app, computador, { actual: persona.contrasena, nueva: `${NUEVA} uno` }),
          cambiar(app, celular, { actual: persona.contrasena, nueva: `${NUEVA} dos` }),
        ]);

      // Una tercera conexión bloquea la fila: las dos peticiones verifican la
      // contraseña actual (ambas bien) y quedan esperando para escribir. Al
      // soltarla, la segunda ya no encuentra el hash que verificó.
      let enCurso: ReturnType<typeof pedir> | undefined;
      await db.transaction(async (bloqueo) => {
        await bloqueo
          .select({ id: usuariosAdmin.id })
          .from(usuariosAdmin)
          .where(eq(usuariosAdmin.email, email))
          .for('update');
        enCurso = pedir();
        await new Promise((listo) => setTimeout(listo, 1500));
      });
      const respuestas = await enCurso!;

      expect(respuestas.map((r) => r.statusCode).sort()).toEqual([200, 409]);
      const perdedora = respuestas.find((r) => r.statusCode === 409)!;
      expect(perdedora.json()).toMatchObject({ error: { codigo: 'CONTRASENA_CAMBIADA' } });
      // Vale la contraseña de la ganadora, no la de la perdedora
      const ganadora = respuestas.findIndex((r) => r.statusCode === 200);
      const sufijo = ganadora === 0 ? 'uno' : 'dos';
      expect(await intentarLogin(app, email, `${NUEVA} ${sufijo}`)).toBe(200);
    } finally {
      await borrarUsuarioDePrueba(db, email);
      await app.close();
    }
  });
});
