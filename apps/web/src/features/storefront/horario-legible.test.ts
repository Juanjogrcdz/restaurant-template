import type { Turno } from '@restaurante/shared';
import { describe, expect, it } from 'vitest';
import { describirTurno, diaDeLaSemanaEn, ordenarDesdeLunes } from './horario-legible';

const turno = (
  diaSemana: number,
  horaApertura = '11:30',
  horaCierre = '22:00',
  cerrado = false,
): Turno => ({
  diaSemana,
  horaApertura,
  horaCierre,
  cerrado,
});

describe('describirTurno', () => {
  it('muestra el rango de un turno normal', () => {
    expect(describirTurno(turno(2))).toBe('11:30 – 22:00');
  });

  it('aclara cuando el cierre es en la madrugada del día siguiente', () => {
    expect(describirTurno(turno(5, '11:30', '02:00'))).toBe('11:30 – 02:00 (madrugada)');
  });

  it('muestra "Cerrado" en los días de descanso', () => {
    expect(describirTurno(turno(1, '00:00', '00:00', true))).toBe('Cerrado');
  });
});

describe('ordenarDesdeLunes', () => {
  it('pone el domingo al final', () => {
    const semana = [0, 1, 2, 3, 4, 5, 6].map((dia) => turno(dia));

    expect(ordenarDesdeLunes(semana).map((t) => t.diaSemana)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });
});

describe('diaDeLaSemanaEn', () => {
  // Viernes 4 de diciembre de 2026, 23:30 en Bogotá = sábado 05:30 en Madrid
  const instante = new Date('2026-12-04T23:30:00-05:00');

  it('usa la zona horaria del restaurante', () => {
    expect(diaDeLaSemanaEn(instante, 'America/Bogota')).toBe(5); // viernes
  });

  it('da otro día para el mismo instante en otra zona', () => {
    expect(diaDeLaSemanaEn(instante, 'Europe/Madrid')).toBe(6); // sábado
  });
});
