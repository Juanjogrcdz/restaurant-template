import type { BaseDeDatos } from './cliente';

/**
 * Ejecuta `trabajo` en una transacción: o se guarda TODO o NADA (si algo lanza
 * un error, PostgreSQL deshace los cambios hechos hasta ahí).
 *
 * Una transacción de Drizzle tiene la misma API de consultas que la base de
 * datos, pero otro tipo en TypeScript; aquí se convierte UNA vez para que el
 * código de los slices reciba siempre un `BaseDeDatos`. Si `db` ya es una
 * transacción (las pruebas), Drizzle usa un SAVEPOINT anidado.
 */
export function enTransaccion<T>(
  db: BaseDeDatos,
  trabajo: (tx: BaseDeDatos) => Promise<T>,
): Promise<T> {
  return db.transaction((tx) => trabajo(tx as unknown as BaseDeDatos));
}
