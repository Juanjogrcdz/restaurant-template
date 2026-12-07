// Se ejecuta antes de cada archivo de pruebas de la web (vitest.config.ts → setupFiles)
import '@testing-library/jest-dom/vitest'; // agrega expect(...).toBeInTheDocument(), etc.
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup(); // desmonta lo que dibujó cada prueba
  localStorage.clear();
  document.documentElement.removeAttribute('style');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
