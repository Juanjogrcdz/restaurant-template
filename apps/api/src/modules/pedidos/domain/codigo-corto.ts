/**
 * CÓDIGO CORTO del pedido (§4.4): "PED-" + 5 caracteres.
 *
 * - Alfabeto de 31 símbolos SIN los que se confunden al dictar o leer
 *   (I/1/L, O/0): "PED-7K3QX" se puede decir por teléfono sin errores.
 * - 31^5 ≈ 28,6 millones de combinaciones.
 * - Aleatoriedad CRIPTOGRÁFICA (crypto.randomInt), no Math.random(): el código
 *   es lo único que protege la consulta pública del pedido, así que no debe
 *   ser predecible a partir de códigos anteriores.
 *
 * La unicidad la garantiza la base de datos (índice UNIQUE); el slice reintenta
 * con otro código si hay colisión.
 */
import { randomInt } from 'node:crypto';

export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LARGO_CODIGO = 5;
export const PREFIJO_CODIGO = 'PED-';

/** Devuelve un entero aleatorio en [0, maximo). Inyectable para las pruebas. */
export type GeneradorAleatorio = (maximo: number) => number;

export function generarCodigoCorto(
  aleatorio: GeneradorAleatorio = (maximo) => randomInt(maximo),
): string {
  let codigo = PREFIJO_CODIGO;
  for (let i = 0; i < LARGO_CODIGO; i++) {
    codigo += ALFABETO_CODIGO[aleatorio(ALFABETO_CODIGO.length)];
  }
  return codigo;
}
