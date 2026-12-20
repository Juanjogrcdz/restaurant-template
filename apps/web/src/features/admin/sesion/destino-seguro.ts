/**
 * ¿A dónde volver después de iniciar sesión? La página de ingreso recibe
 * `?volver=/admin/perfil` para regresar a donde estaba la persona.
 *
 * Solo se aceptan rutas INTERNAS del panel. Sin este filtro, un enlace como
 * /admin/ingresar?volver=https://sitio-falso.com llevaría al dueño, recién
 * autenticado y confiado, a una página falsa (una "redirección abierta").
 */
/**
 * Pantalla de inicio del panel: los pedidos, porque es lo que el restaurante
 * mira todo el día (el catálogo se edita de vez en cuando).
 */
export const INICIO_PANEL = '/admin/pedidos';

export function destinoSeguro(volver: string | null): string {
  if (!volver) return INICIO_PANEL;
  // "/admin" o "/admin/..." pero nunca "//otro-sitio" ni "/admin\\..."
  const esRutaDelPanel = /^\/admin(\/[\w\-/]*)?$/.test(volver);
  return esRutaDelPanel && volver !== '/admin/ingresar' ? volver : INICIO_PANEL;
}
