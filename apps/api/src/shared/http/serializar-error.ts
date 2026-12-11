/**
 * Cómo se escribe un error en los LOGS, sin datos personales.
 *
 * Problema: cuando falla una consulta, Drizzle arma su error con los VALORES
 * de la consulta ("Failed query: insert into pedidos ... params: Ana Pérez,
 * 3001112233, Calle 10...") y PostgreSQL agrega `detail` con la fila completa
 * ("Failing row contains (...)"). Los logs suelen guardarse sin cifrar, en
 * servicios externos y por meses: ahí no deben quedar nombres, teléfonos ni
 * direcciones (Ley 1581 de 2012, Habeas Data).
 *
 * Solución: una LISTA BLANCA. Del error solo se copia lo que sirve para
 * diagnosticar sin exponer a nadie: tipo, mensaje (sin los valores), stack,
 * la consulta con sus marcadores ($1, $2...), el código de PostgreSQL y la
 * restricción que falló. Como el informe de un mecánico: dice qué pieza
 * falló, no a dónde iba el conductor.
 */

/** Campos que se copian tal cual: describen el fallo, no a la persona. */
const CAMPOS_SEGUROS = [
  'code', // SQLSTATE de PostgreSQL (23505, 23514...) o código de Node
  'constraint_name',
  'table_name',
  'column_name',
  'severity',
  'query', // con marcadores $1, $2: sin valores
  'statusCode',
] as const;

/** Profundidad máxima de la cadena `cause` (evita ciclos infinitos). */
const MAX_NIVELES = 5;

/** "Failed query: <consulta>\nparams: <valores>" → solo la consulta. */
function sinParametros(mensaje: string): string {
  const inicio = mensaje.indexOf('\nparams:');
  return inicio === -1 ? mensaje : `${mensaje.slice(0, inicio)}\nparams: [omitidos]`;
}

/** La forma que Fastify espera de un serializador de errores. */
export interface ErrorSerializado {
  type: string;
  message: string;
  stack: string;
  [campo: string]: unknown;
}

export function serializarError(error: Error, nivel = 0): ErrorSerializado {
  const mensaje = sinParametros(error.message);
  const resultado: ErrorSerializado = {
    type: error.constructor.name,
    message: mensaje,
    // El stack empieza repitiendo el mensaje original (con los valores)
    stack: (error.stack ?? '').split(error.message).join(mensaje),
  };

  const campos = error as unknown as Record<string, unknown>;
  for (const campo of CAMPOS_SEGUROS) {
    if (campos[campo] !== undefined) resultado[campo] = campos[campo];
  }

  if (error.cause !== undefined && nivel < MAX_NIVELES) {
    // Una causa que no es Error (un texto, un número) se registra tal cual
    resultado.cause =
      error.cause instanceof Error ? serializarError(error.cause, nivel + 1) : error.cause;
  }
  return resultado;
}
