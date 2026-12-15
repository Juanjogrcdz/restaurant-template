import { describe, expect, it } from 'vitest';
import { calcularVencimientoSesion } from './vencimiento-sesion';

const BOGOTA = 'America/Bogota'; // UTC-5 todo el año

/** Vencimiento como texto ISO, para comparar fácil. */
const vence = (ahora: string, zona = BOGOTA) =>
  calcularVencimientoSesion(new Date(ahora), zona).toISOString();

describe('calcularVencimientoSesion (cortes a las 12 a. m. y 12 p. m.)', () => {
  it.each([
    // [hora local de inicio de sesión, vencimiento esperado (hora local)]
    ['2026-12-15T08:00:00-05:00', '2026-12-15T12:00:00-05:00'], // mañana → mediodía
    ['2026-12-15T13:30:00-05:00', '2026-12-16T00:00:00-05:00'], // tarde → medianoche
    ['2026-12-15T00:00:00-05:00', '2026-12-15T12:00:00-05:00'], // justo en la medianoche
    ['2026-12-15T12:00:00-05:00', '2026-12-16T00:00:00-05:00'], // justo al mediodía
    ['2026-12-15T09:59:59-05:00', '2026-12-15T12:00:00-05:00'], // 2 h 0 min 1 s: alcanza
  ])('entrar %s → vence %s', (ahora, esperado) => {
    expect(vence(ahora)).toBe(new Date(esperado).toISOString());
  });

  it.each([
    ['2026-12-15T11:55:00-05:00', '2026-12-16T00:00:00-05:00'], // 5 min antes del mediodía
    ['2026-12-15T23:30:00-05:00', '2026-12-16T12:00:00-05:00'], // turno de noche
    ['2026-12-15T10:00:01-05:00', '2026-12-16T00:00:00-05:00'], // 1 s menos de 2 h
  ])('con menos de 2 h hasta el corte, salta al siguiente: %s → %s', (ahora, esperado) => {
    expect(vence(ahora)).toBe(new Date(esperado).toISOString());
  });

  it('usa la hora del RESTAURANTE, no la del servidor (UTC)', () => {
    // 2026-12-15T20:00Z: en UTC ya son las 8 p. m., pero en Bogotá son las 3 p. m.
    expect(vence('2026-12-15T20:00:00Z')).toBe('2026-12-16T05:00:00.000Z'); // 12 a. m. Bogotá
    // El mismo instante en Madrid (UTC+1) son las 9 p. m. → medianoche de Madrid
    expect(vence('2026-12-15T20:00:00Z', 'Europe/Madrid')).toBe('2026-12-15T23:00:00.000Z');
  });

  it('día de cambio de horario de verano (Nueva York, 8 mar 2026: el día dura 23 h)', () => {
    // 1:00 a. m. EST (UTC-5). A las 2:00 el reloj salta a las 3:00 (EDT, UTC-4).
    // El mediodía llega a las 16:00Z, no a las 17:00Z como un día normal.
    expect(vence('2026-03-08T06:00:00Z', 'America/New_York')).toBe('2026-03-08T16:00:00.000Z');
  });

  it('día en que la medianoche no existe (Santiago de Chile, 6 sep 2026)', () => {
    // En Chile el reloj salta de 23:59:59 a 01:00:00 al empezar el horario de
    // verano: no hay 00:00. El corte es el primer minuto del nuevo día (01:00).
    expect(vence('2026-09-06T01:00:00Z', 'America/Santiago')).toBe('2026-09-06T04:00:00.000Z');
  });
});
