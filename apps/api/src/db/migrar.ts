/**
 * Aplica las migraciones pendientes: `pnpm db:migrate`.
 *
 * Usa el migrador de drizzle-orm (no drizzle-kit), así el mismo script sirve en
 * desarrollo, en CI y en producción. Drizzle registra en la tabla
 * drizzle.__drizzle_migrations cuáles ya se aplicaron: ejecutarlo dos veces no
 * repite nada (es idempotente).
 *
 * Solo necesita DATABASE_URL (mínimo privilegio). Por eso abre SU PROPIA
 * conexión y no importa el cliente de la API: ese importa env.ts, que exige
 * todas las variables de la API (SESION_SECRETO, CORS...) al cargarse.
 */
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { z } from 'zod';
import { urlBaseDeDatosSchema } from '../shared/config/url-base-de-datos';

const carpetaMigraciones = fileURLToPath(new URL('./migrations', import.meta.url));

const url = urlBaseDeDatosSchema.safeParse(process.env.DATABASE_URL);
if (!url.success) {
  console.error('❌ DATABASE_URL inválida:');
  console.error(z.prettifyError(url.error));
  process.exit(1);
}

// Una sola conexión: las migraciones se aplican una tras otra. Sin los avisos
// (NOTICE) de PostgreSQL: "el esquema drizzle ya existe, se omite" es ruido
const conexion = postgres(url.data, { max: 1, onnotice: () => {} });

try {
  console.log('⏳ Aplicando migraciones...');
  await migrate(drizzle(conexion), { migrationsFolder: carpetaMigraciones });
  console.log('✅ Migraciones aplicadas');
} catch (error) {
  console.error('❌ Error aplicando migraciones:', error);
  process.exitCode = 1;
} finally {
  await conexion.end({ timeout: 5 });
}
