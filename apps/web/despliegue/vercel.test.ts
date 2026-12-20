/**
 * Pruebas del despliegue en Vercel (ADR-23): vercel.json (el proxy /api, el
 * secreto, la caché y los encabezados) y el guardia que corre antes del build.
 */
import { describe, expect, it } from 'vitest';
import nginx from '../nginx.conf?raw';
import configuracionVercel from '../vercel.json';
import { leerApiOrigen, verificarVariables } from './verificar-variables.mjs';

interface Regla {
  source: string;
  headers: { key: string; value: string }[];
}
const vercel = configuracionVercel as unknown as {
  buildCommand: string;
  routes: Record<string, unknown>[];
  rewrites: { source: string; destination: string }[];
  headers: Regla[];
};
const encabezados = (source: string) => vercel.headers.find((h) => h.source === source)?.headers;

describe('vercel.json', () => {
  it('/api va a la API con el origen de la VARIABLE (resuelta en cada petición)', () => {
    expect(vercel.routes).toHaveLength(1);
    expect(vercel.routes[0]).toMatchObject({
      src: '/api/(.*)',
      dest: '${API_ORIGEN}/api/$1',
      env: ['API_ORIGEN'],
    });
  });

  it('agrega el secreto con "set" (reemplaza el que mande un visitante) y sin escribir su valor', () => {
    expect(vercel.routes[0]?.transforms).toEqual([
      {
        type: 'request.headers',
        op: 'set',
        target: { key: 'x-proxy-secreto' },
        args: '$PROXY_SECRETO',
        env: ['PROXY_SECRETO'],
      },
    ]);
  });

  it('la SPA: cualquier otra ruta que no sea un archivo devuelve index.html', () => {
    expect(vercel.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }]);
  });

  it('la API nunca se guarda en la caché de Vercel; /assets sí, para siempre', () => {
    expect(encabezados('/api/(.*)')).toEqual([
      { key: 'x-vercel-enable-rewrite-caching', value: '0' },
    ]);
    expect(encabezados('/assets/(.*)')?.[0]?.value).toContain('immutable');
  });

  it('todas las páginas llevan los MISMOS encabezados de seguridad que nginx.conf', () => {
    const deNginx = [...nginx.matchAll(/^ {2}add_header (\S+) "([^"]+)" always;/gm)].map(
      ([, key, value]) => ({ key, value }),
    );
    expect(deNginx).toHaveLength(4);
    expect(encabezados('/(.*)')).toEqual(deNginx);
  });

  it('el build corre primero el guardia de variables', () => {
    expect(vercel.buildCommand).toMatch(/^node despliegue\/verificar-variables\.mjs && /);
  });
});

describe('guardia de variables (antes del build)', () => {
  const API = 'https://mi-restaurante.onrender.com';
  const SECRETO = 'x'.repeat(48);

  it.each([
    [undefined, 'Falta API_ORIGEN'],
    ['  ', 'Falta API_ORIGEN'],
    ['mi-api.onrender.com', 'no es una URL válida'],
    ['http://mi-api.onrender.com', 'https://'],
    ['https://mi-api.onrender.com/api', 'sin ruta'],
    ['https://mi-api.onrender.com/', 'sin ruta ni barra final'],
    ['https://mi-api.onrender.com?x=1', 'sin ruta'],
  ])('API_ORIGEN=%j → error claro (%s)', (valor, mensaje) => {
    expect(() => leerApiOrigen(valor)).toThrow(mensaje);
  });

  it('acepta el dominio solo (con espacios alrededor)', () => {
    expect(leerApiOrigen(` ${API} `)).toBe(API);
  });

  it('rechaza VITE_API_URL: el navegador saltaría el proxy y la cookie no viajaría', () => {
    expect(() =>
      verificarVariables({ API_ORIGEN: API, PROXY_SECRETO: SECRETO, VITE_API_URL: API }),
    ).toThrow('deja VITE_API_URL vacía');
  });

  it('exige PROXY_SECRETO de al menos 32 caracteres', () => {
    expect(() => verificarVariables({ API_ORIGEN: API })).toThrow('Falta PROXY_SECRETO');
    expect(() => verificarVariables({ API_ORIGEN: API, PROXY_SECRETO: 'corto' })).toThrow(
      'Falta PROXY_SECRETO',
    );
    expect(() => verificarVariables({ API_ORIGEN: API, PROXY_SECRETO: SECRETO })).not.toThrow();
  });
});
