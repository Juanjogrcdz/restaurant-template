import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Las variables VITE_* se leen del .env de la RAÍZ del monorepo (uno solo para todo)
  envDir: '../../',
});
