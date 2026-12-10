import type { EstadoPedido } from '@restaurante/shared';

/** Cómo se le explica cada estado a quien hizo el pedido (sin jerga interna). */
export const TEXTOS_ESTADO: Record<EstadoPedido, { titulo: string; descripcion: string }> = {
  PENDIENTE_PAGO: {
    titulo: 'Recibido',
    descripcion: 'Recibimos tu pedido. Te confirmaremos el pago y la entrega por WhatsApp.',
  },
  EN_PROCESO: {
    titulo: 'En preparación',
    descripcion: 'Estamos preparando tu pedido.',
  },
  PAGADO: {
    titulo: 'Pagado',
    descripcion: 'Confirmamos tu pago. Tu pedido está en camino o listo para recoger.',
  },
  ENTREGADO: {
    titulo: 'Entregado',
    descripcion: '¡Tu pedido fue entregado! Buen provecho.',
  },
  CANCELADO: {
    titulo: 'Cancelado',
    descripcion: 'Este pedido fue cancelado. Si tienes dudas, escríbenos por WhatsApp.',
  },
};

/** El camino "feliz", en orden. CANCELADO no está: se muestra aparte. */
export const PASOS_PEDIDO: readonly EstadoPedido[] = [
  'PENDIENTE_PAGO',
  'EN_PROCESO',
  'PAGADO',
  'ENTREGADO',
];
