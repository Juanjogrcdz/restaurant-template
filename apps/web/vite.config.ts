import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Guardia: `vite build` debe empaquetar React en modo PRODUCCIÓN.
 *
 * Vite lee el .env de la raíz (compartido con la API). Si ahí aparece
 * NODE_ENV=development, el build sale "bien" pero con React de desarrollo:
 * ~60% más pesado y más lento, sin ningún error visible. Ya pasó una vez
 * (Fase 1, Día 4). Esta guardia convierte ese error silencioso en uno ruidoso.
 */
function exigirModoProduccion(): Plugin {
  return {
    name: 'exigir-modo-produccion',
    apply: 'build',
    configResolved(config) {
      if (config.mode === 'production' && !config.isProduction) {
        throw new Error(
          'El build de producción quedó en modo desarrollo. Revisa que el .env ' +
            'de la raíz NO defina NODE_ENV=development (ver .env.example).',
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), exigirModoProduccion()],
  // Las variables VITE_* se leen del .env de la RAÍZ del monorepo (uno solo para todo)
  envDir: '../../',
});
