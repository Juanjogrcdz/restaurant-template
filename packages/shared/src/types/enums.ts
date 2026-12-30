/**
 * Enums de dominio compartidos entre la API y la web.
 *
 * Patrón: arreglo `as const` + tipo derivado. El arreglo existe en tiempo de
 * ejecución (sirve para validar con Zod y pintar selects en la UI) y el tipo
 * existe en tiempo de compilación. Una sola fuente de verdad para ambos.
 */

/** Ciclo de vida de un pedido. Ver máquina de estados en docs/ESPECIFICACION.md §4.4. */
export const ESTADOS_PEDIDO = [
  'PENDIENTE_PAGO',
  'EN_PROCESO',
  'PAGADO',
  'ENTREGADO',
  'CANCELADO',
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

/** Forma en que el cliente recibe su pedido. */
export const TIPOS_ENTREGA = ['RECOGER', 'DOMICILIO'] as const;
export type TipoEntrega = (typeof TIPOS_ENTREGA)[number];

/** Roles del personal del restaurante. Ver matriz de permisos en §4.2. */
export const ROLES_ADMIN = ['ADMIN', 'OPERADOR'] as const;
export type RolAdmin = (typeof ROLES_ADMIN)[number];

/**
 * Estado de una UNIDAD DE SERVICIO del salón: una mesa suelta o una unión de
 * mesas. Ver docs/ESPECIFICACION_APP.md §2.3.
 */
export const ESTADOS_MESA = ['LIBRE', 'OCUPADA', 'RESERVADA'] as const;
export type EstadoMesa = (typeof ESTADOS_MESA)[number];

/** Qué es una unidad de servicio del salón. */
export const TIPOS_UNIDAD = ['MESA', 'UNION'] as const;
export type TipoUnidad = (typeof TIPOS_UNIDAD)[number];

/** Ciclo de vida de una reserva. Ver docs/ESPECIFICACION_APP.md §2.5. */
export const ESTADOS_RESERVA = ['PENDIENTE', 'LLEGO', 'NO_LLEGO', 'CANCELADA'] as const;
export type EstadoReserva = (typeof ESTADOS_RESERVA)[number];
