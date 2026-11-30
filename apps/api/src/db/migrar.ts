/**
 * Aplica las migraciones pendientes: `pnpm db:migrate`.
 *
 * Usa el migrador de drizzle-orm (no drizzle-kit), así el mismo script sirve en
 * desarrollo, en CI y en producción. Drizzle registra en la tabla
 * drizzle.__drizzle_migrations cuáles ya se aplicaron: ejecutarlo dos veces no
 * repite nada (es idempotente).
 */
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { cerrarConexion, db } from '../shared/db/cliente';

const carpetaMigraciones = fileURLToPath(new URL('./migrations', import.meta.url));

try {
  console.log('⏳ Aplicando migraciones...');
  await migrate(db, { migrationsFolder: carpetaMigraciones });
  console.log('✅ Migraciones aplicadas');
} catch (error) {
  console.error('❌ Error aplicando migraciones:', error);
  process.exitCode = 1;
} finally {
  await cerrarConexion();
}
