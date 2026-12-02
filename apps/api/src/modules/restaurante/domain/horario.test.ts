import { describe, expect, it } from 'vitest';
import {
  aMinutos,
  cruzaMedianoche,
  esZonaHorariaValida,
  estaAbierto,
  horaLocal,
  type TurnoDelDia,
} from './horario';

/** Mismos horarios que los datos demo: lunes cerrado, viernes y sábado hasta las 02:00. */
const HORARIOS: TurnoDelDia[] = [
  { diaSemana: 0, horaApertura: '12:00', horaCierre: '17:00', cerrado: false },
  { diaSemana: 1, horaApertura: '00:00', horaCierre: '00:00', cerrado: true },
  { diaSemana: 2, horaApertura: '11:30', horaCierre: '22:00', cerrado: false },
  { diaSemana: 3, horaApertura: '11:30', horaCierre: '22:00', cerrado: false },
  { diaSemana: 4, horaApertura: '11:30', horaCierre: '22:00', cerrado: false },
  { diaSemana: 5, horaApertura: '11:30', horaCierre: '02:00', cerrado: false },
  { diaSemana: 6, horaApertura: '11:30', horaCierre: '02:00', cerrado: false },
];

const BOGOTA = 'America/Bogota';

/** Fecha y hora "de reloj" en Bogotá (UTC-5, sin horario de verano). */
const enBogota = (fechaHora: string) => new Date(`${fechaHora}:00-05:00`);

describe('estaAbierto (America/Bogota)', () => {
  it.each([
    // [descripción, fecha y hora local, abierto]
    ['martes al mediodía', '2026-12-01T12:00', true],
    ['martes un minuto antes de abrir', '2026-12-01T11:29', false],
    ['martes justo a la hora de apertura (inclusiva)', '2026-12-01T11:30', true],
    ['martes un minuto antes de cerrar', '2026-12-01T21:59', true],
    ['martes justo a la hora de cierre (exclusiva)', '2026-12-01T22:00', false],
    ['lunes (día de descanso)', '2026-11-30T13:00', false],
    ['domingo en la tarde', '2026-12-06T14:00', true],
    ['domingo a la hora de cierre', '2026-12-06T17:00', false],
  ])('%s → %s', (_descripcion, fechaHora, esperado) => {
    expect(estaAbierto(HORARIOS, enBogota(fechaHora), BOGOTA)).toBe(esperado);
  });

  describe('turnos que cruzan la medianoche', () => {
    it.each([
      ['viernes 23:30 (turno del viernes)', '2026-12-04T23:30', true],
      ['sábado 01:59 (todavía es el turno del viernes)', '2026-12-05T01:59', true],
      ['sábado 02:00 (terminó el turno del viernes)', '2026-12-05T02:00', false],
      ['sábado 10:00 (aún no abre el turno del sábado)', '2026-12-05T10:00', false],
      ['domingo 01:00 (todavía es el turno del sábado)', '2026-12-06T01:00', true],
      ['lunes 01:00 (el domingo NO cruza la medianoche)', '2026-12-07T01:00', false],
    ])('%s → %s', (_descripcion, fechaHora, esperado) => {
      expect(estaAbierto(HORARIOS, enBogota(fechaHora), BOGOTA)).toBe(esperado);
    });
  });

  it('un día sin horario registrado se considera cerrado', () => {
    const sinMartes = HORARIOS.filter((turno) => turno.diaSemana !== 2);

    expect(estaAbierto(sinMartes, enBogota('2026-12-01T12:00'), BOGOTA)).toBe(false);
  });

  it('apertura igual al cierre significa abierto 24 horas', () => {
    const veinticuatroHoras: TurnoDelDia[] = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({
      diaSemana: dia,
      horaApertura: '00:00',
      horaCierre: '00:00',
      cerrado: false,
    }));

    expect(estaAbierto(veinticuatroHoras, enBogota('2026-12-01T03:17'), BOGOTA)).toBe(true);
  });
});

describe('la zona horaria del restaurante manda, no la del servidor', () => {
  it('sábado 03:00 en UTC es viernes 22:00 en Bogotá: está ABIERTO', () => {
    // Un servidor en la nube (UTC) que usara su propio reloj vería "sábado 03:00"
    // y respondería CERRADO. Es exactamente el bug que evita ADR-01.
    const instante = new Date('2026-12-05T03:00:00Z');

    expect(estaAbierto(HORARIOS, instante, BOGOTA)).toBe(true);
  });

  it('el mismo instante da resultados distintos en Bogotá y en Madrid', () => {
    const instante = new Date('2026-12-02T16:00:00Z'); // miércoles

    // Bogotá: 11:00 (abre a las 11:30) · Madrid: 17:00
    expect(estaAbierto(HORARIOS, instante, BOGOTA)).toBe(false);
    expect(estaAbierto(HORARIOS, instante, 'Europe/Madrid')).toBe(true);
  });
});

describe('utilidades de horario', () => {
  it('horaLocal convierte un instante UTC al día y la hora de la zona', () => {
    expect(horaLocal(new Date('2026-12-05T03:00:00Z'), BOGOTA)).toEqual({
      diaSemana: 5, // viernes
      minutos: 22 * 60,
    });
  });

  it('aMinutos convierte HH:mm a minutos desde la medianoche', () => {
    expect(aMinutos('00:00')).toBe(0);
    expect(aMinutos('11:30')).toBe(690);
    expect(aMinutos('23:59')).toBe(1439);
  });

  it.each(['24:00', '9:30', '12:60', 'mediodía'])('aMinutos rechaza "%s"', (hora) => {
    expect(() => aMinutos(hora)).toThrow('Hora inválida');
  });

  it('cruzaMedianoche detecta los turnos nocturnos', () => {
    expect(cruzaMedianoche(HORARIOS[5]!)).toBe(true); // viernes 11:30 → 02:00
    expect(cruzaMedianoche(HORARIOS[2]!)).toBe(false); // martes 11:30 → 22:00
  });

  it('esZonaHorariaValida acepta identificadores IANA y rechaza el resto', () => {
    expect(esZonaHorariaValida('America/Bogota')).toBe(true);
    expect(esZonaHorariaValida('Europe/Madrid')).toBe(true);
    expect(esZonaHorariaValida('Bogota')).toBe(false);
    expect(esZonaHorariaValida('GMT-5 Colombia')).toBe(false);
  });
});
