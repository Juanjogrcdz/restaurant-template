import { defineConfig } from 'vitest/config';

/**
 * Configuración raíz de Vitest: cada paquete del monorepo es un "proyecto" con
 * su propia configuración. `pnpm test` en la raíz los ejecuta todos.
 */
export default defineConfig({
  test: {
    projects: ['packages/shared', 'apps/api', 'apps/web'],
  },
});
