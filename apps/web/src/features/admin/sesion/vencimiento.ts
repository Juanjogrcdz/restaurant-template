/**
 * Texto del vencimiento de la sesión, en la hora DEL RESTAURANTE (la misma
 * con la que la API calculó el corte de las 12) y escrita como en su país
 * (`formatoRegional`: "12:00 a. m." en Colombia, "0:00" en España).
 */
export function describirVencimiento(
  venceEn: string,
  { zonaHoraria, formatoRegional }: { zonaHoraria: string; formatoRegional: string },
): string {
  const hora = new Intl.DateTimeFormat(formatoRegional, {
    timeZone: zonaHoraria,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(venceEn));
  // Espacios que no se parten: "12:00 a. m." nunca queda "12:00 a." + "m."
  return `Tu sesión vence a las ${hora.replace(/\s/g, '\u00A0')}`;
}

/**
 * Espera mínima entre dos preguntas de "¿sigo con sesión?". Si el reloj del
 * computador va ADELANTADO respecto al servidor, la web cree que la sesión ya
 * venció pero la API dice que no: sin este piso, el panel preguntaría una y
 * otra vez sin pausa (un ciclo infinito de peticiones).
 */
export const ESPERA_MINIMA_MS = 60_000;

/**
 * Lo máximo que acepta setTimeout (~24,8 días). Con un número mayor, el
 * navegador NO espera: dispara el temporizador de inmediato.
 */
export const ESPERA_MAXIMA_MS = 2 ** 31 - 1;

/**
 * Milisegundos hasta el vencimiento (+1 s de margen: la API acepta el pase
 * hasta el segundo exacto, inclusive), entre ESPERA_MINIMA_MS y ESPERA_MAXIMA_MS.
 */
export function msHastaVencer(venceEn: string, ahora: Date = new Date()): number {
  const faltan = new Date(venceEn).getTime() - ahora.getTime() + 1000;
  return Math.min(ESPERA_MAXIMA_MS, Math.max(ESPERA_MINIMA_MS, faltan));
}
