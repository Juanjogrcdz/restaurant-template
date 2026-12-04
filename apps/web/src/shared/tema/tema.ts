/**
 * TEMA DINÁMICO: los colores y el nombre vienen de la base de datos.
 *
 * Funciona como un teatro con luces programables: el CSS (Tailwind) dice
 * "este botón usa la luz primaria" (`bg-primario`), y este archivo decide de
 * qué color es esa luz, escribiendo variables CSS en <html>. Cambiar de
 * restaurante = cambiar los colores en la BD, sin tocar un solo componente.
 *
 * CACHÉ (ESPECIFICACION §7): la última configuración se guarda en localStorage
 * y se aplica ANTES de que React arranque. Así, en la segunda visita, la página
 * nace con los colores correctos y no "parpadea" con colores por defecto
 * mientras la API (quizá dormida) responde.
 */
import { colorHexSchema, type PerfilRestaurante } from '@restaurante/shared';
import { z } from 'zod';

/** La versión en la clave permite cambiar el formato en el futuro sin leer basura vieja. */
export const CLAVE_TEMA = 'restaurante.tema.v1';

export const temaSchema = z.object({
  nombreComercial: z.string().min(1),
  colorPrimarioHex: colorHexSchema,
  colorAcentoHex: colorHexSchema,
});

export type Tema = z.infer<typeof temaSchema>;

export function temaDesdePerfil(perfil: PerfilRestaurante): Tema {
  const { nombreComercial, colorPrimarioHex, colorAcentoHex } = perfil;
  return { nombreComercial, colorPrimarioHex, colorAcentoHex };
}

// --- Contraste (accesibilidad WCAG 2.x) ---------------------------------------

/** Luminancia relativa de un color #RRGGBB, de 0 (negro) a 1 (blanco). */
function luminancia(hex: string): number {
  const canales = [1, 3, 5].map((inicio) => parseInt(hex.slice(inicio, inicio + 2), 16) / 255);
  const [r, g, b] = canales.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contraste(hexA: string, hexB: string): number {
  const [clara, oscura] = [luminancia(hexA), luminancia(hexB)].sort((a, b) => b - a);
  return (clara! + 0.05) / (oscura! + 0.05);
}

export const TEXTO_CLARO = '#FFFFFF';
export const TEXTO_OSCURO = '#111827';

/**
 * Color de texto legible sobre un fondo dado. El dueño elige su color de marca
 * y la plantilla decide sola si el texto encima va blanco u oscuro: un amarillo
 * con texto blanco sería ilegible.
 */
export function colorDeTextoLegible(fondoHex: string): string {
  return contraste(fondoHex, TEXTO_CLARO) >= contraste(fondoHex, TEXTO_OSCURO)
    ? TEXTO_CLARO
    : TEXTO_OSCURO;
}

// --- Aplicar y cachear ---------------------------------------------------------

export function aplicarTema(tema: Tema, raiz: HTMLElement = document.documentElement): void {
  raiz.style.setProperty('--tema-primario', tema.colorPrimarioHex);
  raiz.style.setProperty('--tema-sobre-primario', colorDeTextoLegible(tema.colorPrimarioHex));
  raiz.style.setProperty('--tema-acento', tema.colorAcentoHex);
  raiz.style.setProperty('--tema-sobre-acento', colorDeTextoLegible(tema.colorAcentoHex));
  document.title = tema.nombreComercial;
}

/**
 * localStorage puede fallar (modo privado de Safari, almacenamiento lleno o
 * bloqueado). La caché es una mejora, no un requisito: si falla, se ignora.
 */
export function guardarTema(tema: Tema, almacen: Storage = localStorage): void {
  try {
    almacen.setItem(CLAVE_TEMA, JSON.stringify(tema));
  } catch {
    // Sin caché: la próxima visita simplemente espera a la API
  }
}

/**
 * Lo guardado en localStorage NO es confiable: pudo editarlo el usuario, una
 * extensión o una versión vieja de la web. Se valida igual que una respuesta de
 * la API, y si no sirve se borra.
 */
export function leerTemaGuardado(almacen: Storage = localStorage): Tema | null {
  try {
    const texto = almacen.getItem(CLAVE_TEMA);
    if (texto === null) return null;
    const tema = temaSchema.safeParse(JSON.parse(texto));
    if (tema.success) return tema.data;
    almacen.removeItem(CLAVE_TEMA);
  } catch {
    // JSON corrupto o almacenamiento bloqueado: se trata como "sin caché"
  }
  return null;
}

/** Se llama en main.tsx, antes del primer render. */
export function aplicarTemaGuardado(): void {
  const tema = leerTemaGuardado();
  if (tema) aplicarTema(tema);
}
