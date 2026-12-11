import { CODIGOS_CLIENTE, ErrorDeApi } from '../../shared/api/cliente';
import { mensajeAmigable } from '../../shared/ui/mensaje-de-error';

/**
 * Mensaje para un error al ENVIAR el pedido. Los errores de negocio de la API
 * (cerrado, agotado, demasiadas solicitudes…) ya traen un mensaje pensado para
 * el cliente, en español: se muestra tal cual. El resto, el mensaje genérico.
 */
export function mensajeErrorPedido(error: unknown): string {
  if (!(error instanceof ErrorDeApi)) return mensajeAmigable(error);
  if (error.codigo === 'VALIDACION') return 'Revisa los datos del formulario e intenta de nuevo.';

  const esDelCliente = Object.values<string>(CODIGOS_CLIENTE).includes(error.codigo);
  const esDeNegocio = error.estado !== null && error.estado >= 400 && error.estado < 500;
  return esDeNegocio && !esDelCliente && error.message ? error.message : mensajeAmigable(error);
}

/**
 * ¿Falló porque algún plato se agotó o desapareció del menú mientras el
 * cliente llenaba el formulario? Entonces hay que volver al carrito: al
 * recargar el menú, esos platos aparecen marcados como "No disponible".
 */
export function esPorPlatosNoDisponibles(error: unknown): boolean {
  return (
    error instanceof ErrorDeApi &&
    (error.codigo === 'PLATO_AGOTADO' || error.codigo === 'PLATO_NO_ENCONTRADO')
  );
}
