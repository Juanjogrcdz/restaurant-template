/**
 * SLICE #8 — consultar-estado-pedido (público): GET /api/v1/pedidos/:codigoCorto
 *
 * Cualquiera que tenga el código puede consultar el estado, por eso la
 * respuesta es MÍNIMA (§5): código, estado, ítems, total, tipo de entrega y
 * fecha. Nunca teléfono, dirección, notas ni nombre del cliente.
 *
 * Defensa en profundidad: esos datos ni siquiera se LEEN de la base de datos.
 * Si un día alguien agrega un campo a la respuesta por error, no hay nada
 * sensible en memoria que se pueda filtrar.
 */
import { calcularTotales, codigoCortoSchema, type PedidoPublico } from '@restaurante/shared';
import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { detallePedidos, pedidos } from '../../../../db/schema/pedidos';
import { env } from '../../../../shared/config/env';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';

export async function consultarEstadoPedido(
  db: BaseDeDatos,
  codigoCorto: string,
): Promise<PedidoPublico> {
  const [pedido] = await db
    .select({
      id: pedidos.id,
      codigoCorto: pedidos.codigoCorto,
      estado: pedidos.estado,
      total: pedidos.totalCalculado,
      tipoEntrega: pedidos.tipoEntrega,
      creadoEn: pedidos.creadoEn,
    })
    .from(pedidos)
    .where(eq(pedidos.codigoCorto, codigoCorto));

  if (!pedido) {
    throw new ErrorDeAplicacion(
      404,
      'PEDIDO_NO_ENCONTRADO',
      'No encontramos un pedido con ese código. Revisa que esté bien escrito.',
    );
  }

  const lineas = await db
    .select({
      nombre: detallePedidos.nombrePlatoHistorico,
      precioUnitario: detallePedidos.precioUnitarioHistorico,
      cantidad: detallePedidos.cantidad,
    })
    .from(detallePedidos)
    .where(eq(detallePedidos.pedidoId, pedido.id))
    // Los id son UUID aleatorios (no reflejan el orden de inserción): se
    // ordena por nombre para que la respuesta sea siempre la misma.
    .orderBy(asc(detallePedidos.nombrePlatoHistorico));

  const { subtotales } = calcularTotales(lineas);

  return {
    codigoCorto: pedido.codigoCorto,
    estado: pedido.estado,
    items: lineas.map((linea, i) => ({
      nombre: linea.nombre,
      cantidad: linea.cantidad,
      subtotal: subtotales[i]!,
    })),
    total: pedido.total,
    tipoEntrega: pedido.tipoEntrega,
    creadoEn: pedido.creadoEn.toISOString(),
  };
}

const parametrosSchema = z.object({ codigoCorto: codigoCortoSchema });

export function registrarConsultarEstadoPedido(
  app: FastifyInstance,
  { db }: { db: BaseDeDatos },
): void {
  app.get(
    '/api/v1/pedidos/:codigoCorto',
    // Límite propio (§5.1): dificulta probar códigos al azar para "adivinar" pedidos
    {
      config: {
        rateLimit: { max: env.LIMITE_CONSULTAR_PEDIDO_POR_MINUTO, timeWindow: '1 minute' },
      },
    },
    (request) => {
      // "ped-7k3qx" → "PED-7K3QX"; un formato imposible responde 400 VALIDACION
      const { codigoCorto } = parametrosSchema.parse(request.params);
      return consultarEstadoPedido(db, codigoCorto);
    },
  );
}
