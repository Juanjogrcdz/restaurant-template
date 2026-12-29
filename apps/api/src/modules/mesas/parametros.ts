/**
 * Parámetros de ruta del módulo (/:id). Se validan ANTES de llegar a la base de
 * datos: un id mal formado ("abc") haría fallar a PostgreSQL con un 500; así se
 * responde 400 VALIDACION.
 */
import { z } from 'zod';

/** Mayor valor de un INTEGER de PostgreSQL (columnas SERIAL). */
const MAXIMO_INTEGER = 2_147_483_647;

export const parametroIdSchema = z.object({
  id: z.coerce.number().int().positive().max(MAXIMO_INTEGER),
});
