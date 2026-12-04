import { CODIGOS_CLIENTE, ErrorDeApi } from '../api/cliente';

/** Traduce un error técnico a un mensaje para el cliente del restaurante. */
export function mensajeAmigable(error: unknown): string {
  if (!(error instanceof ErrorDeApi)) return 'Algo salió mal. Intenta de nuevo.';

  switch (error.codigo) {
    case CODIGOS_CLIENTE.SIN_CONEXION:
      return 'No pudimos conectar. Revisa tu conexión a internet e intenta de nuevo.';
    case 'RESTAURANTE_NO_CONFIGURADO':
      return 'Este sitio todavía se está configurando. Vuelve pronto.';
    default:
      return error.estado !== null && error.estado >= 500
        ? 'Tenemos un problema temporal. Intenta de nuevo en un momento.'
        : 'Algo salió mal. Intenta de nuevo.';
  }
}
