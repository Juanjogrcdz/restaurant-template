/**
 * Parámetros de ruta del catálogo (/:id). Se validan ANTES de llegar a la base
 * de datos: un id mal formado ("abc" donde va un UUID) haría fallar a
 * PostgreSQL con un error 500; así se responde 400 VALIDACION.
 */
import { z } from 'zod';

/** Mayor valor de un INTEGER de PostgreSQL (columna SERIAL). */
const MAXIMO_INTEGER = 2_147_483_647;

export const parametroIdPlatoSchema = z.object({ id: z.uuid() });

export const parametroIdCategoriaSchema = z.object({
  id: z.coerce.number().int().positive().max(MAXIMO_INTEGER),
});
