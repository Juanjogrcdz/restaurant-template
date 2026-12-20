import { describe, expect, it } from 'vitest';
import { destinoSeguro, INICIO_PANEL } from './destino-seguro';
import {
  describirVencimiento,
  ESPERA_MAXIMA_MS,
  ESPERA_MINIMA_MS,
  msHastaVencer,
} from './vencimiento';

describe('destinoSeguro', () => {
  it.each(['/admin', '/admin/perfil', '/admin/catalogo'])('acepta la ruta del panel %s', (ruta) => {
    expect(destinoSeguro(ruta)).toBe(ruta);
  });

  it.each([
    ['sin parámetro', null],
    ['otro sitio', 'https://sitio-falso.example'],
    ['URL sin protocolo', '//sitio-falso.example'],
    ['barra invertida', '/admin\\@sitio-falso.example'],
    ['ruta de la tienda', '/pedido/PED-12345'],
    ['la propia página de ingreso', '/admin/ingresar'],
    ['javascript:', 'javascript:alert(1)'],
  ])('%s → inicio del panel', (_caso, volver) => {
    expect(destinoSeguro(volver)).toBe(INICIO_PANEL);
  });
});

describe('vencimiento de la sesión', () => {
  it('se describe en la hora del restaurante, no en la del navegador', () => {
    // 05:00 UTC = medianoche en Bogotá = 06:00 en Madrid
    const bogota = { zonaHoraria: 'America/Bogota', formatoRegional: 'es-CO' };
    expect(describirVencimiento('2026-12-16T05:00:00.000Z', bogota)).toMatch(
      /^Tu sesión vence a las 12:00\u00A0a\.\u00A0m\.$/,
    );
    const madrid = { zonaHoraria: 'Europe/Madrid', formatoRegional: 'es-ES' };
    expect(describirVencimiento('2026-12-16T05:00:00.000Z', madrid)).toMatch(/6:00$/);
  });

  it('se escribe con el formato regional del restaurante (no uno fijo de Colombia)', () => {
    const miami = { zonaHoraria: 'America/New_York', formatoRegional: 'en-US' };
    expect(describirVencimiento('2026-12-16T05:00:00.000Z', miami)).toBe(
      'Tu sesión vence a las 12:00\u00A0AM',
    );
    const madrid = { zonaHoraria: 'Europe/Madrid', formatoRegional: 'es-ES' };
    expect(describirVencimiento('2026-12-16T23:00:00.000Z', madrid)).toBe(
      'Tu sesión vence a las 0:00',
    );
  });

  it('el temporizador espera hasta 1 s DESPUÉS del vencimiento', () => {
    const ahora = new Date('2026-12-16T04:00:00.000Z');
    expect(msHastaVencer('2026-12-16T05:00:00.000Z', ahora)).toBe(3_601_000);
  });

  it('con el reloj del computador adelantado, espera al menos 1 minuto (sin ciclo infinito)', () => {
    const ahora = new Date('2026-12-16T04:00:00.000Z');
    expect(msHastaVencer('2026-12-16T03:00:00.000Z', ahora)).toBe(ESPERA_MINIMA_MS);
  });

  it('un vencimiento muy lejano no desborda setTimeout (que lo dispararía YA)', () => {
    const ahora = new Date('2026-12-16T04:00:00.000Z');
    expect(msHastaVencer('2099-12-16T05:00:00.000Z', ahora)).toBe(ESPERA_MAXIMA_MS);
  });
});
