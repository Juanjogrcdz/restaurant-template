import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// drizzle-kit no carga el .env por sí solo: lo cargamos si existe (en CI y en
// producción las variables ya vienen del entorno).
const rutaEnv = '../../.env';
if (existsSync(rutaEnv)) {
  process.loadEnvFile(rutaEnv);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Falta DATABASE_URL (copia .env.example como .env en la raíz del repo)');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  // En TypeScript escribimos camelCase (precioActual) y en SQL queda snake_case (precio_actual)
  casing: 'snake_case',
  dbCredentials: { url: databaseUrl },
  strict: true,
  verbose: true,
});
