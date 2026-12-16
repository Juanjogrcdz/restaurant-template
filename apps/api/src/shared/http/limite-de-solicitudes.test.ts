/**
 * Pruebas del LÍMITE DE SOLICITUDES por IP (ESPECIFICACION §5.1).
 *
 * Cada construirApp() tiene sus propios contadores (en memoria), así que las
 * pruebas no se afectan entre sí. Se usan peticiones inválidas a propósito
 * (cuerpo vacío, código inexistente): el límite cuenta TODAS las solicitudes,
 * válidas o no, y así no se crean pedidos reales.
 */
import { errorApiSchema } from '@restaurante/shared';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { construirApp } from '../../app';
import { env } from '../config/env';
import { cerrarConexion, db } from '../db/cliente';

let app: FastifyInstance;

beforeEach(async () => {
  app = await construirApp({ db });
});

afterEach(async () => {
  await app.close();
});

afterAll(async () => {
  await cerrarConexion();
});

/** Envía `veces` peticiones iguales y devuelve los códigos HTTP. */
async function repetir(veces: number, opciones: InjectOptions): Promise<number[]> {
  const estados: number[] = [];
  for (let i = 0; i < veces; i++) estados.push((await app.inject(opciones)).statusCode);
  return estados;
}

const CREAR_PEDIDO: InjectOptions = { method: 'POST', url: '/api/v1/pedidos', payload: {} };

describe('límite de solicitudes', () => {
  it(`crear pedido: ${env.LIMITE_CREAR_PEDIDO_POR_MINUTO} por minuto; el siguiente recibe 429`, async () => {
    const estados = await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO + 1, CREAR_PEDIDO);

    expect(estados.slice(0, -1).every((estado) => estado === 400)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });

  it('el 429 usa el formato estándar de errores y dice cuándo reintentar', async () => {
    await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO, CREAR_PEDIDO);

    const respuesta = await app.inject({
      ...CREAR_PEDIDO,
      headers: { origin: 'http://localhost:5173' },
    });

    expect(respuesta.statusCode).toBe(429);
    const { error } = errorApiSchema.parse(respuesta.json());
    expect(error.codigo).toBe('DEMASIADAS_SOLICITUDES');
    expect(error.mensaje).toMatch(/Intenta de nuevo en \d+ segundos/);
    expect(Number(respuesta.headers['retry-after'])).toBeGreaterThan(0);
    // Con CORS: el navegador puede LEER el 429 (si no, vería "sin conexión")
    expect(respuesta.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('cuenta por IP: otra persona no paga por el abuso de una', async () => {
    await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO + 1, {
      ...CREAR_PEDIDO,
      remoteAddress: '203.0.113.1',
    });

    const otra = await app.inject({ ...CREAR_PEDIDO, remoteAddress: '203.0.113.2' });

    expect(otra.statusCode).toBe(400); // no 429
  });

  it(`consultar pedido: ${env.LIMITE_CONSULTAR_PEDIDO_POR_MINUTO} por minuto`, async () => {
    const estados = await repetir(env.LIMITE_CONSULTAR_PEDIDO_POR_MINUTO + 1, {
      method: 'GET',
      url: '/api/v1/pedidos/PED-ZZZZZ',
    });

    expect(estados.slice(0, -1).every((estado) => estado === 404)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });

  it(`resto de rutas públicas: ${env.LIMITE_GENERAL_POR_MINUTO} por minuto`, async () => {
    const estados = await repetir(env.LIMITE_GENERAL_POR_MINUTO + 1, {
      method: 'GET',
      url: '/api/v1/restaurante',
    });

    expect(estados.slice(0, -1).every((estado) => estado === 200)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });

  it('los límites de cada ruta son independientes', async () => {
    await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO + 1, CREAR_PEDIDO);

    const menu = await app.inject({ method: 'GET', url: '/api/v1/catalogo' });

    expect(menu.statusCode).toBe(200);
  });

  it('la ruta de salud nunca se limita (la plataforma la consulta seguido)', async () => {
    const estados = await repetir(env.LIMITE_GENERAL_POR_MINUTO + 5, {
      method: 'GET',
      url: '/api/v1/salud',
    });

    expect(estados.every((estado) => estado === 200)).toBe(true);
  });
});

describe('IP detrás de un proxy (TRUST_PROXY)', () => {
  const desde = (ip: string): InjectOptions => ({
    ...CREAR_PEDIDO,
    remoteAddress: '10.0.0.1', // el proxy: siempre la misma IP
    headers: { 'x-forwarded-for': ip },
  });

  it('sin confiar en el proxy, inventar X-Forwarded-For NO salta el límite', async () => {
    // Un atacante cambia el encabezado en cada petición para parecer otra persona
    const estados: number[] = [];
    for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
      estados.push((await app.inject(desde(`198.51.100.${i}`))).statusCode);
    }

    expect(estados.at(-1)).toBe(429);
  });

  it('confiando en NUESTRO proxy, cada visitante real tiene su propio contador', async () => {
    const conProxy = await construirApp({ db, confiarEnProxy: 'uniquelocal' });
    try {
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        await conProxy.inject(desde('198.51.100.1'));
      }

      const bloqueado = await conProxy.inject(desde('198.51.100.1'));
      const otroVisitante = await conProxy.inject(desde('198.51.100.2'));

      expect(bloqueado.statusCode).toBe(429);
      expect(otroVisitante.statusCode).toBe(400);
    } finally {
      await conProxy.close();
    }
  });

  it('inventar la PRIMERA IP de la cadena no salta el límite (auditoría Día 8)', async () => {
    // El atacante envía "X-Forwarded-For: <inventada>" y nuestro proxy AGREGA
    // al final la IP real desde la que le llegó la petición (198.51.100.77)
    const conProxy = await construirApp({ db, confiarEnProxy: 'uniquelocal' });
    try {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        const respuesta = await conProxy.inject(desde(`203.0.113.${i}, 198.51.100.77`));
        estados.push(respuesta.statusCode);
      }

      expect(estados.at(-1)).toBe(429);
    } finally {
      await conProxy.close();
    }
  });

  it('quien le habla DIRECTO a la API (sin pasar por el proxy) no puede inventar su IP', async () => {
    const conProxy = await construirApp({ db, confiarEnProxy: 'uniquelocal' });
    try {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        const respuesta = await conProxy.inject({
          ...CREAR_PEDIDO,
          remoteAddress: '203.0.113.200', // IP pública: no es nuestro proxy
          headers: { 'x-forwarded-for': `198.51.100.${i}` },
        });
        estados.push(respuesta.statusCode);
      }

      expect(estados.at(-1)).toBe(429);
    } finally {
      await conProxy.close();
    }
  });
});
