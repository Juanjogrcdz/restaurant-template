import type { IncomingHttpHeaders } from 'node:http';
import { describe, expect, it } from 'vitest';
import { aplicarIpDelProxy, ENCABEZADO_SECRETO_PROXY } from './ip-desde-proxy.js';

const SECRETO = 'pulsera-de-prueba-con-mas-de-32-caracteres';
const proxy = { secreto: SECRETO, encabezadoIp: 'x-real-ip' };

function encabezados(extra: IncomingHttpHeaders = {}): IncomingHttpHeaders {
  return { 'x-forwarded-for': '198.51.100.9, 76.76.21.21', 'x-real-ip': '198.51.100.9', ...extra };
}

describe('aplicarIpDelProxy', () => {
  it('con la pulsera auténtica, X-Forwarded-For queda solo con la IP del visitante', () => {
    const h = encabezados({ [ENCABEZADO_SECRETO_PROXY]: SECRETO });
    aplicarIpDelProxy(h, proxy);
    expect(h['x-forwarded-for']).toBe('198.51.100.9');
  });

  it('la pulsera nunca sigue adentro: ni la auténtica ni una falsa llegan a las rutas', () => {
    const autentica = encabezados({ [ENCABEZADO_SECRETO_PROXY]: SECRETO });
    const falsa = encabezados({ [ENCABEZADO_SECRETO_PROXY]: 'inventada' });
    aplicarIpDelProxy(autentica, proxy);
    aplicarIpDelProxy(falsa, proxy);
    expect(autentica).not.toHaveProperty(ENCABEZADO_SECRETO_PROXY);
    expect(falsa).not.toHaveProperty(ENCABEZADO_SECRETO_PROXY);
  });

  it('sin pulsera válida no toca X-Forwarded-For', () => {
    const h = encabezados({ [ENCABEZADO_SECRETO_PROXY]: 'inventada' });
    aplicarIpDelProxy(h, proxy);
    expect(h['x-forwarded-for']).toBe('198.51.100.9, 76.76.21.21');
  });

  it('usa el encabezado de IP configurado', () => {
    const h = encabezados({
      [ENCABEZADO_SECRETO_PROXY]: SECRETO,
      'cf-connecting-ip': '203.0.113.7',
    });
    aplicarIpDelProxy(h, { secreto: SECRETO, encabezadoIp: 'cf-connecting-ip' });
    expect(h['x-forwarded-for']).toBe('203.0.113.7');
  });
});
