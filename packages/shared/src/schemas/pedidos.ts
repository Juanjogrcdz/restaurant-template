import { z } from 'zod';
import { ESTADOS_PEDIDO, TIPOS_ENTREGA } from '../types/enums';
import { dineroSchema } from './catalogo';

/**
 * Código público del pedido: PED- + 5 caracteres de un alfabeto sin símbolos
 * que se confundan al dictarlos (sin I, L, O, 0, 1). Ver §4.4 y ADR-02.
 * Acepta "ped-7k3qx " y lo normaliza a "PED-7K3QX" (la persona lo escribe a mano).
 */
export const codigoCortoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^PED-[A-HJKMNP-Z2-9]{5}$/, 'Formato esperado: PED-XXXXX');

/** Límites para que un pedido absurdo (o malicioso) no llegue a la base de datos. */
export const LIMITES_PEDIDO = {
  maxItems: 30,
  maxCantidadPorItem: 50,
} as const;

/** Texto opcional: espacios de sobra se recortan y "" cuenta como "sin texto". */
const textoOpcional = (maximo: number) =>
  z
    .string()
    .trim()
    .max(maximo)
    .transform((texto) => (texto === '' ? undefined : texto))
    .optional();

/**
 * Una línea del carrito. Nótese lo que NO viaja: el PRECIO. El navegador solo
 * dice "qué y cuánto"; el precio lo pone el servidor desde la base de datos.
 * Así nadie puede pedir una bandeja paisa a $1 editando la petición.
 */
export const itemPedidoSchema = z.object({
  platoId: z.uuid(),
  cantidad: z.number().int().min(1).max(LIMITES_PEDIDO.maxCantidadPorItem),
  notas: textoOpcional(255),
});

/** CONTRATO HTTP de POST /api/v1/pedidos (cuerpo de la petición) */
export const crearPedidoSchema = z
  .object({
    nombreCliente: z.string().trim().min(2, 'Escribe tu nombre').max(100),
    telefonoContacto: z
      .string()
      .trim()
      .min(1, 'Escribe tu teléfono')
      .max(25)
      .regex(/^\+?[\d\s()-]+$/, 'Solo números, espacios, +, - y paréntesis')
      .refine((telefono) => {
        const digitos = telefono.replace(/\D/g, '').length;
        return digitos >= 7 && digitos <= 15;
      }, 'El teléfono debe tener entre 7 y 15 dígitos'),
    tipoEntrega: z.enum(TIPOS_ENTREGA),
    direccionEntrega: textoOpcional(300),
    notasGenerales: textoOpcional(500),
    items: z.array(itemPedidoSchema).min(1, 'El carrito está vacío').max(LIMITES_PEDIDO.maxItems),
  })
  .refine((pedido) => pedido.tipoEntrega !== 'DOMICILIO' || pedido.direccionEntrega, {
    message: 'La dirección es obligatoria para domicilios',
    path: ['direccionEntrega'],
  });

/** CONTRATO HTTP de la respuesta 201 de POST /api/v1/pedidos */
export const pedidoCreadoSchema = z.object({
  codigoCorto: z.string(),
  total: dineroSchema,
  /** wa.me con el mensaje ya escrito: el navegador solo tiene que abrirlo. */
  whatsappUrl: z.url(),
});

/**
 * CONTRATO HTTP de GET /api/v1/pedidos/:codigoCorto (consulta PÚBLICA).
 * Mínimo a propósito: quien adivine un código no debe ver teléfono, dirección,
 * notas ni nombre del cliente (§5, slice #8).
 */
export const pedidoPublicoSchema = z.object({
  codigoCorto: z.string(),
  estado: z.enum(ESTADOS_PEDIDO),
  items: z.array(
    z.object({
      nombre: z.string(),
      cantidad: z.number().int(),
      subtotal: dineroSchema,
    }),
  ),
  total: dineroSchema,
  tipoEntrega: z.enum(TIPOS_ENTREGA),
  creadoEn: z.iso.datetime({ offset: true }),
});

/**
 * CONTRATO HTTP de PATCH /api/v1/admin/pedidos/:id/estado (slice #10).
 *
 * `desde` es el estado que la persona VEÍA al tocar el botón. El cambio solo
 * se aplica si el pedido sigue ahí: si otra persona lo cambió mientras tanto,
 * la API responde 409 PEDIDO_DESACTUALIZADO en vez de actuar con información
 * vieja (el problema de la "actualización perdida").
 */
export const cambioEstadoPedidoSchema = z
  .object({
    desde: z.enum(ESTADOS_PEDIDO, 'Estado de origen inválido'),
    estado: z.enum(ESTADOS_PEDIDO, 'Estado de destino inválido'),
  })
  .strict()
  .refine((c) => c.desde !== c.estado, {
    error: 'El estado nuevo debe ser distinto del actual',
    path: ['estado'],
  });

/** Respuesta del cambio de estado. */
export const estadoPedidoCambiadoSchema = z.object({
  id: z.uuid(),
  codigoCorto: z.string(),
  estado: z.enum(ESTADOS_PEDIDO),
  actualizadoEn: z.iso.datetime({ offset: true }),
});

/** Lo que el navegador ENVÍA (antes de normalizar: puede traer espacios, "", etc.) */
export type CrearPedidoEntrada = z.input<typeof crearPedidoSchema>;
/** Lo que el servidor USA (ya validado y normalizado) */
export type CrearPedido = z.output<typeof crearPedidoSchema>;
export type ItemPedido = z.output<typeof itemPedidoSchema>;
export type PedidoCreado = z.infer<typeof pedidoCreadoSchema>;
export type PedidoPublico = z.infer<typeof pedidoPublicoSchema>;
export type CambioEstadoPedido = z.infer<typeof cambioEstadoPedidoSchema>;
export type EstadoPedidoCambiado = z.infer<typeof estadoPedidoCambiadoSchema>;
