/**
 * MATRIZ DE PERMISOS del catálogo en el panel (§4.2 de la especificación):
 * cada ruta probada con cada tipo de visitante. Como revisar, puerta por
 * puerta, que el vigilante deja pasar solo a quien corresponde.
 *
 *   - Sin sesión → 401 en todas.
 *   - OPERADOR → puede ver el catálogo y marcar agotados; 403 en el resto.
 *   - ADMIN → puede todo.
 *
 * Solo se mira el CÓDIGO de estado: lo que hace cada ruta ya lo prueban sus
 * propios archivos. Un 2xx o un 4xx de validación (400/404/422) significa
 * "el guardia lo dejó pasar"; 401/403 significa que no.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { cerrarConexion, db } from '../../shared/db/cliente';
import { idDePlato } from '../../shared/pruebas/datos-de-catalogo';
import { comoUsuario } from '../../shared/pruebas/sesiones';
import { enTransaccionDesechable } from '../../shared/pruebas/transaccion-desechable';

afterAll(async () => {
  await cerrarConexion();
});

const ID_PLATO = '{plato}';

const rutas = [
  { metodo: 'GET', url: '/api/v1/admin/catalogo', operador: true },
  { metodo: 'PATCH', url: `/api/v1/admin/platos/${ID_PLATO}/disponibilidad`, operador: true },
  { metodo: 'POST', url: '/api/v1/admin/categorias', operador: false },
  { metodo: 'PUT', url: '/api/v1/admin/categorias/1', operador: false },
  { metodo: 'PUT', url: '/api/v1/admin/categorias/orden', operador: false },
  { metodo: 'POST', url: '/api/v1/admin/platos', operador: false },
  { metodo: 'PUT', url: `/api/v1/admin/platos/${ID_PLATO}`, operador: false },
] as const;

const casos = rutas.flatMap(
  (ruta) =>
    [
      { ...ruta, quien: 'sin sesión', rol: null, esperado: 'rechazo 401' },
      {
        ...ruta,
        quien: 'OPERADOR',
        rol: 'OPERADOR',
        esperado: ruta.operador ? 'pasa' : 'rechazo 403',
      },
      { ...ruta, quien: 'ADMIN', rol: 'ADMIN', esperado: 'pasa' },
    ] as const,
);

describe('Permisos de las rutas del catálogo en el panel', () => {
  it.each(casos)('$quien → $metodo $url: $esperado', async ({ metodo, url, rol, esperado }) => {
    await enTransaccionDesechable(db, (tx) =>
      comoUsuario(tx, rol, async (pedir) => {
        const urlReal = url.replace(ID_PLATO, await idDePlato(tx, 'Bandeja paisa'));

        // Cuerpo vacío a propósito: si el guardia deja pasar, la validación
        // responde 400 y nada cambia; si no, responde 401/403 antes de mirarlo
        const respuesta = await pedir({ method: metodo, url: urlReal, payload: {} });

        if (esperado === 'rechazo 401') expect(respuesta.statusCode).toBe(401);
        else if (esperado === 'rechazo 403') expect(respuesta.statusCode).toBe(403);
        else expect([200, 400]).toContain(respuesta.statusCode);
      }),
    );
  });
});
