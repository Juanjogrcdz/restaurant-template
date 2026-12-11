/**
 * Vive en `shared` porque lo usan la web (menú, carrito) y la API (mensaje de
 * WhatsApp): el cliente debe ver el MISMO texto en ambos lugares.
 *
 * Formatea un precio para MOSTRARLO. Convertir a número aquí es seguro porque
 * no se hacen cuentas: los totales se calculan aparte, en unidades mínimas
 * enteras (ver unidades-minimas.ts).
 *
 * Moneda Y formato son los del RESTAURANTE (decisión del Arquitecto): un
 * restaurante de Bogotá muestra "$ 32.000" a todos sus visitantes, porque ese
 * es el precio que se cobra allí, sin importar el idioma del navegador.
 */
/** Cómo cobra el restaurante: moneda y formato regional (ambos de su configuración). */
export interface Moneda {
  monedaCodigo: string;
  formatoRegional: string;
}

export function formatearPrecio(
  precio: string,
  monedaCodigo: string,
  formatoRegional: string,
): string {
  return new Intl.NumberFormat(formatoRegional, {
    style: 'currency',
    currency: monedaCodigo,
    currencyDisplay: 'narrowSymbol',
    // "$ 32.000" en lugar de "$ 32.000,00"; "$9.50" conserva sus decimales
    trailingZeroDisplay: 'stripIfInteger',
  }).format(Number(precio));
}
