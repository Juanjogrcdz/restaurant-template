/**
 * La URL de PostgreSQL, validada por separado del resto del entorno.
 *
 * Vive en su propio archivo (sin efectos al importarlo) porque la usan dos
 * programas con necesidades distintas:
 *   - la API (env.ts), que valida TODAS sus variables al arrancar;
 *   - el script de migraciones (db/migrar.ts), que solo necesita ESTA.
 * Mínimo privilegio: migrar la base de datos no debe exigir el secreto de
 * sesiones ni la configuración de CORS. Antes los pedía (env.ts valida todo
 * al importarse) y el despliegue fallaba sin ellos.
 */
import { z } from 'zod';

export const urlBaseDeDatosSchema = z
  .string()
  .url()
  .refine((url) => url.startsWith('postgres://') || url.startsWith('postgresql://'), {
    message: 'Debe ser una URL de PostgreSQL (postgres://...)',
  });
