/**
 * SLICE #10 — cambiar-estado-pedido (ADMIN y OPERADOR)
 * PATCH /api/v1/admin/pedidos/:id/estado   { "desde": "EN_PROCESO", "estado": "PAGADO" }
 *
 * Dos protecciones distintas:
 *
 * 1. LA MÁQUINA DE ESTADOS (§4.4): solo flechas permitidas. PAGADO → CANCELADO
 *    no existe → 409 TRANSICION_INVALIDA. No hace falta la base de datos.
 *
 * 2. "COMPARA Y CAMBIA" (concurrencia optimista): el cambio se aplica con
 *      UPDATE ... SET estado = :estado WHERE id = :id AND estado = :desde
 *    Una sola sentencia: comparar y cambiar ocurren juntos, no hay hueco entre
 *    "leer" y "escribir" por donde se cuele otra persona. Si el pedido ya no
 *    estaba en `desde`, no se toca nada y se explica por qué.
 *
 *    ¿Por qué no un cerrojo (FOR UPDATE) como en gestionar-usuarios? Allí había
 *    que verificar DOS filas juntas. Aquí es una sola fila con una sola
 *    condición: el UPDATE condicional basta, y nadie espera a nadie.
 *
 * Repetir un cambio que ya está hecho (doble toque, reintento tras una mala
 * conexión) responde 200 sin modificar nada: es IDEMPOTENTE.
 */
import {
  cambioEstadoPedidoSchema,
  type EstadoPedidoCambiado,
  puedeTransicionar,
  siguientesEstados,
} from '@restaurante/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pedidos } from '../../../../db/schema/pedidos';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';

const parametroIdPedidoSchema = z.object({ id: z.uuid() });

const NOMBRE_DE_ESTADO = {
  PENDIENTE_PAGO: 'pendiente de pago',
  EN_PROCESO: 'en proceso',
  PAGADO: 'pagado',
  ENTREGADO: 'entregado',
  CANCELADO: 'cancelado',
} as const;

const columnas = {
  id: pedidos.id,
  codigoCorto: pedidos.codigoCorto,
  estado: pedidos.estado,
  actualizadoEn: pedidos.actualizadoEn,
};

const aRespuesta = (
  fila: {
    actualizadoEn: Date;
  } & Omit<EstadoPedidoCambiado, 'actualizadoEn'>,
): EstadoPedidoCambiado => ({
  ...fila,
  actualizadoEn: fila.actualizadoEn.toISOString(),
});

export async function cambiarEstadoPedido(
  db: BaseDeDatos,
  id: string,
  entrada: unknown,
): Promise<EstadoPedidoCambiado> {
  const { desde, estado } = cambioEstadoPedidoSchema.parse(entrada);

  if (!puedeTransicionar(desde, estado)) {
    const permitidos = siguientesEstados(desde);
    throw new ErrorDeAplicacion(
      409,
      'TRANSICION_INVALIDA',
      permitidos.length === 0
        ? `Un pedido ${NOMBRE_DE_ESTADO[desde]} ya no puede cambiar de estado.`
        : `Un pedido ${NOMBRE_DE_ESTADO[desde]} no puede pasar a ${NOMBRE_DE_ESTADO[estado]}.`,
      { desde, estado, permitidos },
    );
  }

  // Compara y cambia, en una sola sentencia
  const [cambiado] = await db
    .update(pedidos)
    .set({ estado })
    .where(and(eq(pedidos.id, id), eq(pedidos.estado, desde)))
    .returning(columnas);
  if (cambiado) return aRespuesta(cambiado);

  // No cambió nada: ¿por qué? (esta lectura ya no decide nada, solo explica)
  const [actual] = await db.select(columnas).from(pedidos).where(eq(pedidos.id, id));
  if (!actual) {
    throw new ErrorDeAplicacion(404, 'PEDIDO_NO_ENCONTRADO', 'Ese pedido no existe.');
  }
  // Ya estaba en el estado pedido (doble toque o reintento): misión cumplida
  if (actual.estado === estado) return aRespuesta(actual);

  throw new ErrorDeAplicacion(
    409,
    'PEDIDO_DESACTUALIZADO',
    `Alguien cambió este pedido mientras lo mirabas: ahora está ${NOMBRE_DE_ESTADO[actual.estado]}. Revísalo antes de seguir.`,
    { estadoActual: actual.estado },
  );
}

export function registrarCambiarEstadoPedido(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  app.patch(
    '/api/v1/admin/pedidos/:id/estado',
    { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') },
    (request) => {
      const { id } = parametroIdPedidoSchema.parse(request.params);
      return cambiarEstadoPedido(db, id, request.body);
    },
  );
}
