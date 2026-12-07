/**
 * Presentación de los horarios. El cálculo de "¿abierto ahora?" vive en el
 * SERVIDOR (fuente única de verdad); aquí solo se decide cómo mostrarlos.
 */
import type { Turno } from '@restaurante/shared';

export const NOMBRES_DIAS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

/** En español la semana se lee de lunes a domingo (la BD guarda 0 = domingo). */
export function ordenarDesdeLunes(horarios: readonly Turno[]): Turno[] {
  return [...horarios].sort((a, b) => ((a.diaSemana + 6) % 7) - ((b.diaSemana + 6) % 7));
}

/** "11:30 – 22:00", "11:30 – 02:00 (madrugada)" o "Cerrado". */
export function describirTurno(turno: Turno): string {
  if (turno.cerrado) return 'Cerrado';
  const cruzaMedianoche = turno.horaCierre <= turno.horaApertura;
  return `${turno.horaApertura} – ${turno.horaCierre}${cruzaMedianoche ? ' (madrugada)' : ''}`;
}

const DIAS_EN_INGLES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Día de la semana (0–6) en la zona horaria DEL RESTAURANTE, no la del
 * visitante: un turista en Madrid que mira un restaurante de Bogotá debe ver
 * resaltado el día que es en Bogotá.
 */
export function diaDeLaSemanaEn(instante: Date, zonaHoraria: string): number {
  const nombre = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: zonaHoraria,
  }).format(instante);
  return DIAS_EN_INGLES.indexOf(nombre);
}
