/**
 * Reconoce errores concretos de PostgreSQL. Drizzle envuelve el error original
 * del driver (postgres.js) en `cause`, así que se revisa toda la cadena.
 */

/** Código SQLSTATE de PostgreSQL para "valor duplicado en un índice UNIQUE". */
const VIOLACION_DE_UNICIDAD = '23505';

interface ErrorDePostgres {
  code?: unknown;
  constraint_name?: unknown;
  cause?: unknown;
}

/** ¿El error es un valor repetido en la restricción UNIQUE `restriccion`? */
export function esViolacionDeUnicidad(error: unknown, restriccion: string): boolean {
  let actual: unknown = error;
  for (let nivel = 0; nivel < 5 && actual instanceof Error; nivel++) {
    const candidato = actual as ErrorDePostgres;
    if (candidato.code === VIOLACION_DE_UNICIDAD && candidato.constraint_name === restriccion) {
      return true;
    }
    actual = candidato.cause;
  }
  return false;
}
