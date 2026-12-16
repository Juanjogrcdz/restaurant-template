/**
 * Pedidos de prueba insertados DIRECTAMENTE en la base de datos, en el estado
 * y la fecha que la prueba necesite (crear-pedido siempre empieza en
 * PENDIENTE_PAGO y exige el local abierto: aquí no interesa eso).
 * Úsese dentro de enTransaccionDesechable.
 */
import type { EstadoPedido, TipoEntrega } from '@restaurante/shared';
import { randomInt } from 'node:crypto';
import { detallePedidos, pedidos } from '../../db/schema/pedidos';
import type { BaseDeDatos } from '../db/cliente';

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface OpcionesPedidoDePrueba {
  estado?: EstadoPedido;
  nombreCliente?: string;
  codigoCorto?: string;
  tipoEntrega?: TipoEntrega;
  creadoEn?: Date;
}

export async function insertarPedidoDePrueba(
  baseDeDatos: BaseDeDatos,
  opciones: OpcionesPedidoDePrueba = {},
) {
  const codigoCorto =
    opciones.codigoCorto ??
    `PED-${Array.from({ length: 5 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('')}`;
  const tipoEntrega = opciones.tipoEntrega ?? 'RECOGER';
  const [pedido] = await baseDeDatos
    .insert(pedidos)
    .values({
      codigoCorto,
      nombreClienteTemporal: opciones.nombreCliente ?? 'Cliente de prueba',
      telefonoContacto: '3001234567',
      tipoEntrega,
      direccionEntrega: tipoEntrega === 'DOMICILIO' ? 'Calle 10 # 20-30' : null,
      notasGenerales: null,
      totalCalculado: '32000.00',
      estado: opciones.estado ?? 'PENDIENTE_PAGO',
      ...(opciones.creadoEn && { creadoEn: opciones.creadoEn, actualizadoEn: opciones.creadoEn }),
    })
    .returning();
  await baseDeDatos.insert(detallePedidos).values({
    pedidoId: pedido!.id,
    platoId: '00000000-0000-4000-8000-0000000000aa',
    nombrePlatoHistorico: 'Bandeja paisa',
    precioUnitarioHistorico: '32000.00',
    cantidad: 1,
  });
  return pedido!;
}
