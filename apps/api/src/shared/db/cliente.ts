import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../config/env';

/**
 * Conexión única a PostgreSQL para toda la API.
 *
 * `postgres` mantiene un pool (grupo) de conexiones reutilizables: abrir una
 * conexión nueva por cada consulta sería como llamar a un taxi distinto para
 * cada cuadra del recorrido. Con ~30 usuarios simultáneos, 10 conexiones sobran
 * y además respetan los límites de los planes gratuitos (Neon, Supabase).
 */
export const conexionSql = postgres(env.DATABASE_URL, {
  max: 10,
  idle_timeout: 30,
});

// casing: 'snake_case' debe coincidir con drizzle.config.ts (camelCase en TS ↔ snake_case en SQL)
export const db = drizzle(conexionSql, { casing: 'snake_case' });

export type BaseDeDatos = typeof db;

/** Cierra el pool. Se usa en el apagado ordenado del servidor y en las pruebas. */
export async function cerrarConexion(): Promise<void> {
  await conexionSql.end({ timeout: 5 });
}
