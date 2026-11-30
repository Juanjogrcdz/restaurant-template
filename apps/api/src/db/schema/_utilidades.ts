import { type SQL, sql } from 'drizzle-orm';
import { timestamp } from 'drizzle-orm/pg-core';

/**
 * Convierte un arreglo de valores permitidos (los enums de @restaurante/shared)
 * en una lista SQL para un CHECK: ('A', 'B', 'C').
 *
 * Así la base de datos y TypeScript leen los valores de la MISMA fuente: si se
 * agrega un estado en shared, la siguiente migración actualiza el CHECK.
 *
 * Se usa sql.raw (texto literal) porque un CHECK es DDL y no admite parámetros
 * ($1, $2). Es seguro: los valores son constantes del código, nunca vienen
 * del usuario.
 */
export function listaSql(valores: readonly string[]): SQL {
  const literales = valores.map((valor) => `'${valor.replaceAll("'", "''")}'`).join(', ');
  return sql.raw(`(${literales})`);
}

/**
 * Marca de tiempo CON zona horaria (timestamptz). PostgreSQL guarda el instante
 * exacto en UTC y lo convierte al mostrarlo, evitando ambigüedades entre el
 * reloj del servidor (UTC) y el del restaurante (America/Bogota, etc.).
 */
export const marcaDeTiempo = () => timestamp({ withTimezone: true }).notNull().defaultNow();
