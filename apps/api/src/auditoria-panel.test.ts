/**
 * AUDITORÍA PERMANENTE DEL PANEL (Día 8): cada ruta /api/v1/admin/* y
 * /api/v1/auth/* exige sesión (salvo las declaradas públicas: entrar y salir),
 * y el OPERADOR recibe 403 en las exclusivas del ADMIN.
 *
 * Las rutas NO se listan a mano: se DESCUBREN mientras la app las registra.
 * Si mañana alguien agrega una ruta al panel y olvida decidir quién puede
 * usarla, la primera prueba falla y le obliga a declararlo en PERMISOS. Si
 * además olvida ponerle el guardia, fallan las otras dos. Como un inventario
 * de puertas hecho recorriendo el edificio, no leyendo un plano viejo.
 */
import type { HTTPMethods } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construirApp } from './app';
import { cerrarConexion, db } from './shared/db/cliente';
import { idDePlato } from './shared/pruebas/datos-de-catalogo';
import { comoUsuario } from './shared/pruebas/sesiones';
import { enTransaccionDesechable } from './shared/pruebas/transaccion-desechable';

/** Matriz de permisos (§4.2 de la especificación), ruta por ruta. */
const PERMISOS: Record<string, 'PUBLICA' | 'SOLO_ADMIN' | 'ADMIN_Y_OPERADOR'> = {
  'POST /api/v1/auth/login': 'PUBLICA',
  'POST /api/v1/auth/logout': 'PUBLICA',
  'GET /api/v1/auth/sesion': 'ADMIN_Y_OPERADOR',
  'PUT /api/v1/auth/contrasena': 'ADMIN_Y_OPERADOR',
  'POST /api/v1/auth/logout/todos': 'ADMIN_Y_OPERADOR',
  'GET /api/v1/admin/catalogo': 'ADMIN_Y_OPERADOR',
  'PATCH /api/v1/admin/platos/:id/disponibilidad': 'ADMIN_Y_OPERADOR',
  'POST /api/v1/admin/categorias': 'SOLO_ADMIN',
  'PUT /api/v1/admin/categorias/orden': 'SOLO_ADMIN',
  'PUT /api/v1/admin/categorias/:id': 'SOLO_ADMIN',
  'POST /api/v1/admin/platos': 'SOLO_ADMIN',
  'PUT /api/v1/admin/platos/:id': 'SOLO_ADMIN',
  'PUT /api/v1/admin/restaurante': 'SOLO_ADMIN',
  'GET /api/v1/admin/usuarios': 'SOLO_ADMIN',
  'POST /api/v1/admin/usuarios': 'SOLO_ADMIN',
  'PATCH /api/v1/admin/usuarios/:id': 'SOLO_ADMIN',
  'PUT /api/v1/admin/usuarios/:id/contrasena': 'SOLO_ADMIN',
  'PATCH /api/v1/admin/pedidos/:id/estado': 'ADMIN_Y_OPERADOR',
  'GET /api/v1/admin/pedidos': 'ADMIN_Y_OPERADOR',
  // App v1: salón (docs/ESPECIFICACION_APP.md §2.6)
  'GET /api/v1/admin/mesas': 'SOLO_ADMIN',
  'POST /api/v1/admin/mesas': 'SOLO_ADMIN',
  'PUT /api/v1/admin/mesas/orden': 'SOLO_ADMIN',
  'PUT /api/v1/admin/mesas/:id': 'SOLO_ADMIN',
  'GET /api/v1/admin/salon': 'ADMIN_Y_OPERADOR',
  'PATCH /api/v1/admin/mesas/:id/estado': 'ADMIN_Y_OPERADOR',
  'PATCH /api/v1/admin/uniones/:id/estado': 'ADMIN_Y_OPERADOR',
  'POST /api/v1/admin/uniones': 'ADMIN_Y_OPERADOR',
  'DELETE /api/v1/admin/uniones/:id': 'ADMIN_Y_OPERADOR',
  // Reservas (App v1, fase 3)
  'GET /api/v1/admin/reservas': 'ADMIN_Y_OPERADOR',
  'POST /api/v1/admin/reservas': 'ADMIN_Y_OPERADOR',
  'PUT /api/v1/admin/reservas/:id': 'ADMIN_Y_OPERADOR',
  'PATCH /api/v1/admin/reservas/:id/estado': 'ADMIN_Y_OPERADOR',
  'POST /api/v1/admin/reservas/:id/apartar': 'ADMIN_Y_OPERADOR',
  // Tiempo real (App v1, fase 4)
  'GET /api/v1/admin/salon/eventos': 'ADMIN_Y_OPERADOR',
};

/**
 * Canales en vivo (SSE): si el guardia deja pasar, la respuesta NO termina, y
 * app.inject() esperaría para siempre. Aquí solo se prueba que sin sesión
 * responden 401; que ADMIN y OPERADOR sí entran lo prueba
 * salon-en-vivo.test.ts con una conexión real.
 */
const CANALES_EN_VIVO = new Set(['GET /api/v1/admin/salon/eventos']);

let rutasDelPanel: { metodo: HTTPMethods; url: string }[] = [];
let rutasProtegidas: typeof rutasDelPanel = [];

beforeAll(async () => {
  const descubiertas: typeof rutasDelPanel = [];
  const app = await construirApp({
    db,
    alRegistrarRuta: ({ method, url }) => {
      if (!/^\/api\/v1\/(admin|auth)\//.test(url)) return;
      for (const metodo of [method].flat()) {
        // HEAD lo crea Fastify solo, como copia de cada GET
        if (metodo !== 'HEAD') descubiertas.push({ metodo, url });
      }
    },
  });
  await app.close();
  rutasDelPanel = descubiertas;
  // Las que exigen sesión. "Cerrar en todos" va AL FINAL: invalida el pase
  // con el que se prueban las demás
  rutasProtegidas = descubiertas
    .filter(({ metodo, url }) => PERMISOS[`${metodo} ${url}`] !== 'PUBLICA')
    .sort((a, b) => Number(a.url.endsWith('/todos')) - Number(b.url.endsWith('/todos')));
});

afterAll(async () => {
  await cerrarConexion();
});

/** URL de ejemplo para una ruta con parámetros. */
async function urlDeEjemplo(url: string, tx: typeof db) {
  return (
    url
      .replace('/platos/:id', `/platos/${await idDePlato(tx, 'Bandeja paisa')}`)
      .replace('/categorias/:id', '/categorias/1')
      .replace('/usuarios/:id', '/usuarios/00000000-0000-4000-8000-000000000000')
      .replace('/pedidos/:id', '/pedidos/00000000-0000-4000-8000-000000000000')
      .replace('/mesas/:id', '/mesas/1')
      // DELETE no lleva cuerpo que validar: con el id 0 (inválido) la ruta
      // responde 400 si el guardia la deja pasar, y no separa nada
      .replace('/uniones/:id', '/uniones/0')
      // Igual: "apartar" tampoco tiene cuerpo, y un id que no es UUID da 400
      .replace('/reservas/:id', '/reservas/0')
  );
}

describe('Auditoría: rutas del panel', () => {
  it('cada ruta del panel tiene su permiso declarado (y no sobran declaraciones)', () => {
    const descubiertas = rutasDelPanel.map(({ metodo, url }) => `${metodo} ${url}`).sort();

    expect(descubiertas.length).toBeGreaterThan(0);
    expect(descubiertas).toEqual(Object.keys(PERMISOS).sort());
  });

  it('SIN sesión, todas responden 401 SIN_SESION (y no tocan nada)', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, null, async (pedir) => {
        for (const { metodo, url } of rutasProtegidas) {
          const respuesta = await pedir({
            method: metodo,
            url: await urlDeEjemplo(url, tx),
            payload: {},
          });

          expect.soft(respuesta.statusCode, `${metodo} ${url}`).toBe(401);
          expect.soft(respuesta.json(), `${metodo} ${url}`).toMatchObject({
            error: { codigo: 'SIN_SESION' },
          });
        }
      }),
    );
  });

  it('como OPERADOR: 403 en las de ADMIN; pasa el guardia en las compartidas', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'OPERADOR', async (pedir) => {
        for (const { metodo, url } of rutasProtegidas) {
          if (CANALES_EN_VIVO.has(`${metodo} ${url}`)) continue;
          // Cuerpo vacío: si el guardia deja pasar, la validación responde 400
          // (o 200 en las lecturas) y nada cambia
          const respuesta = await pedir({
            method: metodo,
            url: await urlDeEjemplo(url, tx),
            payload: {},
          });

          const ruta = `${metodo} ${url}`;
          if (PERMISOS[ruta] === 'SOLO_ADMIN') {
            expect.soft(respuesta.statusCode, ruta).toBe(403);
          } else {
            expect.soft([200, 204, 400], ruta).toContain(respuesta.statusCode);
          }
        }
      }),
    );
  });

  it('como ADMIN: el guardia deja pasar en todas', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'ADMIN', async (pedir) => {
        for (const { metodo, url } of rutasProtegidas) {
          if (CANALES_EN_VIVO.has(`${metodo} ${url}`)) continue;
          const respuesta = await pedir({
            method: metodo,
            url: await urlDeEjemplo(url, tx),
            payload: {},
          });

          expect.soft([200, 204, 400], `${metodo} ${url}`).toContain(respuesta.statusCode);
        }
      }),
    );
  });
});

describe('Auditoría: respuestas privadas y tipo de contenido', () => {
  it('panel y sesión responden Cache-Control: no-store (también los errores); la tienda no', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'ADMIN', async (pedir) => {
        const privadas = [
          await pedir({ method: 'GET', url: '/api/v1/admin/catalogo' }),
          await pedir({ method: 'GET', url: '/api/v1/auth/sesion' }),
          await pedir({ method: 'PUT', url: '/api/v1/admin/categorias/abc', payload: {} }), // 400
        ];
        const publica = await pedir({ method: 'GET', url: '/api/v1/catalogo' });

        for (const respuesta of privadas) {
          expect(respuesta.headers['cache-control']).toBe('no-store');
        }
        expect(publica.headers['cache-control']).toBeUndefined();
      }),
    );
  });

  it('text/plain (lo que puede enviar un formulario de otro sitio) → 415, en panel y tienda', async () => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, 'ADMIN', async (pedir) => {
        for (const url of ['/api/v1/admin/categorias', '/api/v1/pedidos', '/api/v1/auth/login']) {
          const respuesta = await pedir({
            method: 'POST',
            url,
            headers: { 'content-type': 'text/plain' },
            payload: '{"nombre":"CSRF"}',
          });

          expect.soft(respuesta.statusCode, url).toBe(415);
        }
      }),
    );
  });
});
