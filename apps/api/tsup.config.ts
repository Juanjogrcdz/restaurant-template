import { defineConfig } from 'tsup';

/**
 * Empaquetado de producción con tsup (esbuild).
 *
 * `@restaurante/shared` se exporta como código TypeScript, así que se incluye
 * dentro del bundle ("noExternal"). El resto de dependencias (fastify, zod...)
 * quedan externas y se instalan en node_modules dentro del contenedor.
 */
export default defineConfig({
  // server: la API. migrar: aplica las migraciones en producción antes de arrancar.
  entry: { server: 'src/server.ts', migrar: 'src/db/migrar.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@restaurante/shared'],
});
