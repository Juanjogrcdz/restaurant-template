import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'web',
    // jsdom simula el navegador: document, localStorage, CSS variables...
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'despliegue/**/*.test.ts'],
    setupFiles: ['src/shared/pruebas/preparar-pruebas.ts'],
  },
});
