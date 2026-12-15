/**
 * ¿Hasta cuándo dura una sesión del panel?
 *
 * Regla (decisión del Arquitecto, Fase 3): la sesión vence en el próximo
 * "corte" del día, 12:00 a. m. o 12:00 p. m., en la hora del RESTAURANTE (no
 * la del servidor, que en la nube corre en UTC; ver ADR-01). Como el cambio de
 * turno en una portería: a las 12 se renuevan todos los pases.
 *
 * Margen mínimo: si el próximo corte está a menos de MARGEN_MINIMO_MS (quien
 * entra a las 11:55 a. m.), la sesión dura hasta el corte SIGUIENTE. Así nadie
 * recibe un pase que vence a los 5 minutos.
 */

/** Con menos de esto por delante, se salta al corte siguiente. */
export const MARGEN_MINIMO_MS = 2 * 60 * 60 * 1000;

const UN_MINUTO_MS = 60_000;
/** Medio día y un poco más: un corte siempre aparece antes de esto. */
const BUSQUEDA_MAXIMA_MINUTOS = 13 * 60;

/**
 * "Medio día" local de un instante: fecha + mañana/tarde. Dos instantes están
 * en el mismo medio día si comparten esta clave; el corte es donde cambia.
 */
function crearClaveDeMedioDia(zonaHoraria: string): (instante: Date) => string {
  const formato = new Intl.DateTimeFormat('en-US', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  return (instante) => {
    const partes = Object.fromEntries(
      formato.formatToParts(instante).map((parte) => [parte.type, parte.value]),
    );
    return `${partes.year}-${partes.month}-${partes.day}-${Number(partes.hour) < 12 ? 'am' : 'pm'}`;
  };
}

/**
 * Primer minuto en que empieza un medio día distinto al de `desde`.
 *
 * Se avanza de minuto en minuto preguntando a Intl qué hora es en la zona del
 * restaurante, en lugar de sumar "12 horas": en las zonas con horario de
 * verano hay días de 23 o 25 horas y en algunas (Chile, Líbano...) la
 * medianoche NO EXISTE el día del cambio (el reloj salta de 23:59 a 01:00).
 * Buscando "dónde cambia el medio día" esos casos salen bien solos.
 */
function siguienteCorte(desde: Date, claveDe: (instante: Date) => string): Date {
  const actual = claveDe(desde);
  const primerMinuto = Math.floor(desde.getTime() / UN_MINUTO_MS) * UN_MINUTO_MS + UN_MINUTO_MS;
  for (let paso = 0; paso <= BUSQUEDA_MAXIMA_MINUTOS; paso++) {
    const candidato = new Date(primerMinuto + paso * UN_MINUTO_MS);
    if (claveDe(candidato) !== actual) return candidato;
  }
  throw new Error('No se encontró el siguiente corte de sesión (zona horaria inválida)');
}

export function calcularVencimientoSesion(ahora: Date, zonaHoraria: string): Date {
  const claveDe = crearClaveDeMedioDia(zonaHoraria);
  const primero = siguienteCorte(ahora, claveDe);
  return primero.getTime() - ahora.getTime() >= MARGEN_MINIMO_MS
    ? primero
    : siguienteCorte(primero, claveDe);
}
