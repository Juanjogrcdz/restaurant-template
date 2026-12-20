/**
 * Se ejecuta ANTES del build en Vercel (buildCommand de vercel.json).
 *
 * vercel.json reenvía /api/* a ${API_ORIGEN}. Si esa variable falta, Vercel
 * deja el texto "${API_ORIGEN}" tal cual y la tienda queda sin API, sin
 * ningún aviso. Este guardia detiene el despliegue con un mensaje claro.
 * JavaScript plano (no TypeScript) para que corra en cualquier Node sin
 * instalar nada.
 */
import { pathToFileURL } from 'node:url';

/** @param {string | undefined} valor @returns {string} el origen normalizado */
export function leerApiOrigen(valor) {
  if (!valor?.trim()) {
    throw new Error(
      'Falta API_ORIGEN en las variables del proyecto en Vercel (ej. https://mi-api.onrender.com).',
    );
  }
  let url;
  try {
    url = new URL(valor.trim());
  } catch {
    throw new Error(`API_ORIGEN no es una URL válida: "${valor}".`);
  }
  if (url.protocol !== 'https:') {
    throw new Error('API_ORIGEN debe empezar por https:// (la cookie de sesión viaja cifrada).');
  }
  if (url.pathname !== '/' || url.search || url.hash || valor.trim().endsWith('/')) {
    throw new Error(
      `API_ORIGEN debe ser solo el dominio, sin ruta ni barra final: usa "${url.origin}" (el /api lo agrega Vercel).`,
    );
  }
  return url.origin;
}

/** @param {Record<string, string | undefined>} variables */
export function verificarVariables(variables) {
  leerApiOrigen(variables.API_ORIGEN);
  // VITE_API_URL haría que el navegador llame DIRECTO a la API (otro dominio):
  // la cookie del panel no viajaría y nadie podría iniciar sesión.
  if (variables.VITE_API_URL?.trim()) {
    throw new Error(
      'En Vercel deja VITE_API_URL vacía: la web llama a /api en su propio dominio y Vercel la reenvía.',
    );
  }
  if (!variables.PROXY_SECRETO || variables.PROXY_SECRETO.length < 32) {
    throw new Error(
      'Falta PROXY_SECRETO (mínimo 32 caracteres, el MISMO valor que en la API): sin él, la API no distingue a los visitantes y comparten los límites de solicitudes.',
    );
  }
}

// Ejecutado directamente (node despliegue/verificar-variables.mjs), no importado por una prueba
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    verificarVariables(process.env);
    console.log('✅ Variables de despliegue en orden.');
  } catch (error) {
    console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
