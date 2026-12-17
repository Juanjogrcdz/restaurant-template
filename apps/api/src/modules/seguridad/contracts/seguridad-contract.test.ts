/**
 * Los GUARDIAS que usarán las rutas administrativas de todos los módulos.
 * Se prueban con una ruta de ensayo agregada a la app real.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../app';
import { cerrarConexion, db } from '../../../shared/db/cliente';
import { crearUsuarioDePrueba, iniciarSesion } from '../../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../../shared/pruebas/transaccion-desechable';
import { crearSeguridadContract } from './seguridad-contract';

const reloj = () => new Date('2026-12-15T08:00:00-05:00');

afterAll(async () => {
  await cerrarConexion();
});

/** App con dos rutas de ensayo: una para cualquier sesión y otra solo ADMIN. */
async function appConRutasDeEnsayo(tx: Parameters<typeof construirApp>[0]['db']) {
  const app = await construirApp({ db: tx, reloj });
  const seguridad = crearSeguridadContract({ db: tx, reloj });
  app.get('/api/v1/admin/ensayo-sesion', { preHandler: seguridad.exigirSesion }, (request) =>
    seguridad.usuarioDe(request),
  );
  app.get('/api/v1/admin/ensayo-admin', { preHandler: seguridad.exigirRol('ADMIN') }, () => ({
    ok: true,
  }));
  return app;
}

describe('Guardias de sesión y rol', () => {
  it.each([
    ['sin sesión', '/api/v1/admin/ensayo-sesion', 401, null],
    ['sin sesión', '/api/v1/admin/ensayo-admin', 401, null],
    ['OPERADOR', '/api/v1/admin/ensayo-sesion', 200, 'OPERADOR'],
    ['OPERADOR', '/api/v1/admin/ensayo-admin', 403, 'OPERADOR'],
    ['ADMIN', '/api/v1/admin/ensayo-sesion', 200, 'ADMIN'],
    ['ADMIN', '/api/v1/admin/ensayo-admin', 200, 'ADMIN'],
  ] as const)('%s en %s → %i', async (_quien, url, esperado, rol) => {
    await enTransaccionDesechable(db, async (tx) => {
      const app = await appConRutasDeEnsayo(tx);
      try {
        const cookies = rol ? await iniciarSesion(app, await crearUsuarioDePrueba(tx, rol)) : {};

        const respuesta = await app.inject({ method: 'GET', url, cookies });

        expect(respuesta.statusCode).toBe(esperado);
        if (esperado === 403) {
          expect(respuesta.json()).toEqual({
            error: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' },
          });
        }
      } finally {
        await app.close();
      }
    });
  });

  it('usuarioDe entrega id, email, rol y vencimiento de quien hizo la petición', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      const app = await appConRutasDeEnsayo(tx);
      try {
        const operador = await crearUsuarioDePrueba(tx, 'OPERADOR');
        const cookies = await iniciarSesion(app, operador);

        const respuesta = await app.inject({
          method: 'GET',
          url: '/api/v1/admin/ensayo-sesion',
          cookies,
        });

        expect(respuesta.json()).toEqual({
          id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
          email: operador.email,
          rol: 'OPERADOR',
          venceEn: '2026-12-15T17:00:00.000Z',
        });
      } finally {
        await app.close();
      }
    });
  });
});
