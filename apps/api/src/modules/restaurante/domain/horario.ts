/**
 * DOMINIO: ¿el restaurante está abierto en un instante dado?
 *
 * Función PURA: no consulta la base de datos ni lee el reloj del sistema.
 * Recibe todo lo que necesita (horarios, instante y zona horaria) y devuelve
 * siempre el mismo resultado para los mismos datos. Por eso se prueba sin
 * bases de datos ni relojes falsos: basta con pasarle una fecha.
 *
 * Reglas (ESPECIFICACION.md §4.1):
 *  1. Todo se evalúa en la zona horaria del restaurante, nunca en la del servidor.
 *  2. Si hora_cierre <= hora_apertura, el turno CRUZA LA MEDIANOCHE y termina
 *     al día siguiente (ej. sábado 18:00 → domingo 02:00).
 *  3. Por eso, para saber si está abierto "ahora", hay que mirar el turno de
 *     HOY y también el turno de AYER que quizá todavía no ha terminado.
 *  4. La hora de cierre es exclusiva: si cierra a las 22:00, a las 22:00 ya
 *     está cerrado.
 */

export interface TurnoDelDia {
  /** 0 = domingo ... 6 = sábado */
  diaSemana: number;
  /** HH:mm */
  horaApertura: string;
  /** HH:mm */
  horaCierre: string;
  cerrado: boolean;
}

const MINUTOS_POR_DIA = 24 * 60;

/** "11:30" → 690 (minutos desde la medianoche). */
export function aMinutos(hora: string): number {
  const coincidencia = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hora);
  if (!coincidencia) {
    throw new Error(`Hora inválida: "${hora}" (se esperaba HH:mm)`);
  }
  return Number(coincidencia[1]) * 60 + Number(coincidencia[2]);
}

/** Un turno cruza la medianoche cuando cierra a la misma hora o antes de abrir. */
export function cruzaMedianoche(turno: TurnoDelDia): boolean {
  return aMinutos(turno.horaCierre) <= aMinutos(turno.horaApertura);
}

const NUMERO_DE_DIA: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/**
 * Convierte un instante absoluto (Date, que internamente está en UTC) al día de
 * la semana y la hora de reloj que ve una persona en `zonaHoraria`.
 *
 * Ejemplo: 2026-12-05T03:00Z es sábado 03:00 en UTC, pero viernes 22:00 en Bogotá.
 */
export function horaLocal(
  instante: Date,
  zonaHoraria: string,
): { diaSemana: number; minutos: number } {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instante);

  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';

  const diaSemana = NUMERO_DE_DIA[valor('weekday')];
  if (diaSemana === undefined) {
    throw new Error(`No se pudo determinar el día de la semana en "${zonaHoraria}"`);
  }

  return { diaSemana, minutos: Number(valor('hour')) * 60 + Number(valor('minute')) };
}

/** Indica si `zonaHoraria` es un identificador IANA válido (ej. "America/Bogota"). */
export function esZonaHorariaValida(zonaHoraria: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zonaHoraria });
    return true;
  } catch {
    return false;
  }
}

export function estaAbierto(
  horarios: readonly TurnoDelDia[],
  instante: Date,
  zonaHoraria: string,
): boolean {
  const { diaSemana: hoy, minutos: ahora } = horaLocal(instante, zonaHoraria);
  const ayer = (hoy + 6) % 7;

  const turnoDeHoy = horarios.find((turno) => turno.diaSemana === hoy);
  const turnoDeAyer = horarios.find((turno) => turno.diaSemana === ayer);

  // ¿Seguimos dentro del turno nocturno que empezó AYER?
  if (turnoDeAyer && !turnoDeAyer.cerrado && cruzaMedianoche(turnoDeAyer)) {
    if (ahora < aMinutos(turnoDeAyer.horaCierre)) {
      return true;
    }
  }

  // ¿Estamos dentro del turno de HOY?
  if (turnoDeHoy && !turnoDeHoy.cerrado) {
    const apertura = aMinutos(turnoDeHoy.horaApertura);
    const cierre = aMinutos(turnoDeHoy.horaCierre);

    // Si cruza la medianoche, hoy dura desde la apertura hasta el final del día
    const finDeHoy = cruzaMedianoche(turnoDeHoy) ? MINUTOS_POR_DIA : cierre;
    if (ahora >= apertura && ahora < finDeHoy) {
      return true;
    }
  }

  return false;
}
