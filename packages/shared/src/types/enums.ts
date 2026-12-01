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
