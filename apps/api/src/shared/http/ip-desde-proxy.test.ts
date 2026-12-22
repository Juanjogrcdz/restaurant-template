/**
 * Los encabezados de estas pruebas son copia de los que llegaron de verdad a
 * la API en Render (registro de diagnóstico del despliegue, Fase 4):
 *   visitante 179.33.228.140 · Vercel 32.201.83.199 · Cloudflare 172.70.38.199
 *   · balanceador de Render 10.27.193.183
 */
import type { IncomingHttpHeaders } from 'node:http';
import { describe, expect, it } from 'vitest';
import { aplicarIpDelProxy, ENCABEZADO_SECRETO_PROXY } from './ip-desde-proxy.js';

const SECRETO = 'pulsera-de-prueba-con-mas-de-32-caracteres';
const RENDER = {
  secreto: SECRETO,
  encabezadoIp: 'x-vercel-forwarded-for',
  encabezadoPlataforma: 'cf-connecting-ip',
};

/** Una petición que pasó por Vercel (trae la pulsera si se indica). */
function porVercel(pulsera?: string): IncomingHttpHeaders {
  return {
    'x-forwarded-for': '179.33.228.140,32.201.83.199, 172.70.38.199, 10.27.193.183',
    'x-vercel-forwarded-for': '179.33.228.140',
    'cf-connecting-ip': '32.201.83.199', // para Cloudflare, quien conecta es Vercel
    ...(pulsera !== undefined && { [ENCABEZADO_SECRETO_PROXY]: pulsera }),
  };
}

/** Una petición directa a Render que intenta inventar su IP. */
function directa(): IncomingHttpHeaders {
  return {
    'x-forwarded-for': '203.0.113.66,160.79.106.104, 104.22.104.198, 10.31.16.61',
    'x-vercel-forwarded-for': '203.0.113.99', // inventado: sin pulsera no cuenta
    'cf-connecting-ip': '160.79.106.104',
  };
}

describe('aplicarIpDelProxy', () => {
  it('por Vercel con la pulsera auténtica: la IP del visitante, no la de Vercel', () => {
    const h = porVercel(SECRETO);
    aplicarIpDelProxy(h, RENDER);
    expect(h['x-forwarded-for']).toBe('179.33.228.140');
  });

  it('directo a la API: la IP que anotó Cloudflare, no las inventadas', () => {
    const h = directa();
    aplicarIpDelProxy(h, RENDER);
    expect(h['x-forwarded-for']).toBe('160.79.106.104');
  });

  it('con una pulsera falsa, el dato de Vercel no cuenta: queda la IP de quien conecta', () => {
    const h: IncomingHttpHeaders = { ...directa(), [ENCABEZADO_SECRETO_PROXY]: 'inventada' };
    aplicarIpDelProxy(h, RENDER);
    expect(h['x-forwarded-for']).toBe('160.79.106.104');
  });

  it('la pulsera nunca sigue adentro: ni la auténtica ni una falsa llegan a las rutas', () => {
    const autentica = porVercel(SECRETO);
    const falsa = porVercel('inventada');
    aplicarIpDelProxy(autentica, RENDER);
    aplicarIpDelProxy(falsa, RENDER);
    expect(autentica).not.toHaveProperty(ENCABEZADO_SECRETO_PROXY);
    expect(falsa).not.toHaveProperty(ENCABEZADO_SECRETO_PROXY);
  });

  it('con pulsera pero sin el encabezado de Vercel, usa el de la plataforma', () => {
    const h = porVercel(SECRETO);
    delete h['x-vercel-forwarded-for'];
    aplicarIpDelProxy(h, RENDER);
    expect(h['x-forwarded-for']).toBe('32.201.83.199');
  });

  it('valores que no son una IP se ignoran', () => {
    const h: IncomingHttpHeaders = {
      ...porVercel(SECRETO),
      'x-vercel-forwarded-for': 'no-es-ip',
      'cf-connecting-ip': 'tampoco',
    };
    aplicarIpDelProxy(h, RENDER);
    expect(h['x-forwarded-for']).toBe(porVercel()['x-forwarded-for']);
  });

  it('sin secreto ni plataforma (local, Docker) no toca X-Forwarded-For', () => {
    const h = porVercel('');
    aplicarIpDelProxy(h, { secreto: '', encabezadoIp: 'x-vercel-forwarded-for' });
    expect(h['x-forwarded-for']).toBe(porVercel()['x-forwarded-for']);
  });
});
