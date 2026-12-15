import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineProject } from 'vitest/config';

// En local, las pruebas de integración leen la conexión del .env de la raíz.
// En CI las variables vienen definidas en el workflow.
const rutaEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rutaEnv)) {
  process.loadEnvFile(rutaEnv);
}

export default defineProject({
  test: {
    name: 'api',
    environment: 'node',
    // Las pruebas viven JUNTO al código que prueban (dentro de su slice o carpeta)
    include: ['src/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      // Solo para pruebas: un secreto conocido y sin valor fuera de ellas
      SESION_SECRETO: 'secreto-de-pruebas-que-no-se-usa-en-ningun-despliegue',
    },
  },
});
