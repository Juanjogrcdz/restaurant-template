/**
 * DINERO EN UNIDADES MÍNIMAS (centavos) — ver ADR-04.
 *
 * Los precios viajan como texto decimal ("12000.50"). Para SUMAR o MULTIPLICAR
 * se convierten a enteros de centavos (1200050): con enteros no hay errores de
 * punto flotante (en JavaScript, 0.1 + 0.2 = 0.30000000000000004).
 *
 * Límite: NUMERIC(10,2) llega a 99.999.999,99 = 9.999.999.999 centavos, muy por
 * debajo de Number.MAX_SAFE_INTEGER (~9 × 10^15). Los `number` enteros son exactos.
 *
 * Lo usan la API (total oficial del pedido) y la web (total del carrito): el
 * cliente ve el mismo número que después cobra el restaurante.
 */

const FORMATO_DECIMAL = /^(\d+)(?:\.(\d{1,2}))?$/;

/** Máximo que cabe en una columna NUMERIC(10,2), en centavos. */
export const MAXIMO_UNIDADES_MINIMAS = 9_999_999_999;

/** "12000.5" → 1200050 */
export function aUnidadesMinimas(monto: string): number {
  const partes = FORMATO_DECIMAL.exec(monto);
  if (!partes) throw new Error(`Monto inválido: "${monto}"`);
  const [, enteros = '0', decimales = ''] = partes;
  return Number(enteros) * 100 + Number(decimales.padEnd(2, '0'));
}

/** 1200050 → "12000.50" (el formato que espera PostgreSQL y el contrato HTTP) */
export function deUnidadesMinimas(unidades: number): string {
  if (!Number.isSafeInteger(unidades) || unidades < 0) {
    throw new Error(`Unidades mínimas inválidas: ${unidades}`);
  }
  const enteros = Math.trunc(unidades / 100);
  const centavos = unidades % 100;
  return `${enteros}.${String(centavos).padStart(2, '0')}`;
}

export interface LineaConPrecio {
  precioUnitario: string;
  cantidad: number;
}

/**
 * Subtotal de cada línea y total, todo calculado en enteros. Devuelve también
 * los montos en texto, listos para guardar o mostrar.
 */
export function calcularTotales(lineas: readonly LineaConPrecio[]): {
  subtotales: string[];
  total: string;
  totalUnidadesMinimas: number;
} {
  const subtotalesEnUnidades = lineas.map(
    (linea) => aUnidadesMinimas(linea.precioUnitario) * linea.cantidad,
  );
  const totalUnidadesMinimas = subtotalesEnUnidades.reduce((suma, x) => suma + x, 0);
  return {
    subtotales: subtotalesEnUnidades.map(deUnidadesMinimas),
    total: deUnidadesMinimas(totalUnidadesMinimas),
    totalUnidadesMinimas,
  };
}
