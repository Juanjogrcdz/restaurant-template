/**
 * Formatea un precio para MOSTRARLO. Convertir a número aquí es seguro porque
 * no se hacen cuentas: los totales del carrito (Fase 2) se calculan aparte, en
 * unidades mínimas enteras.
 *
 * El formato (separadores, posición del símbolo) sigue el idioma del navegador
 * del visitante: un colombiano ve "$ 32.000"; un estadounidense, "$32,000".
 * La moneda sí viene de la configuración del restaurante.
 */
export function formatearPrecio(
  precio: string,
  monedaCodigo: string,
  idioma: string | readonly string[] = navigator.languages,
): string {
  return new Intl.NumberFormat(idioma as string | string[], {
    style: 'currency',
    currency: monedaCodigo,
    currencyDisplay: 'narrowSymbol',
    // "$32.000" en lugar de "$32.000,00"; "$9,50" conserva sus decimales
    trailingZeroDisplay: 'stripIfInteger',
  }).format(Number(precio));
}
