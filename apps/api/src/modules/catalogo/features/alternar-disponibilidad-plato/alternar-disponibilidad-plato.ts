/**
 * SLICE #6 — alternar-disponibilidad-plato (ADMIN y OPERADOR)
 * PATCH /api/v1/admin/platos/:id/disponibilidad   { "disponible": false }
 *
 * Es el botón "se acabó" de la cocina: el plato sigue en el menú con la
 * insignia "Agotado" y crear-pedido lo rechaza (409 PLATO_AGOTADO).
 *
 * Recibe el valor deseado, no "invierte el actual": si el empleado toca dos
 * veces por error (o reintenta tras una mala conexión), el resultado es el
 * mismo. Es una operación IDEMPOTENTE.
 */
import {
  type DisponibilidadEntrada,
  type DisponibilidadPlato,
  disponibilidadEntradaSchema,
} from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { platos } from '../../../../db/schema/catalogo';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { parametroIdPlatoSchema } from '../../parametros';
import { platoNoEncontrado } from '../../platos-admin';

export async function cambiarDisponibilidadPlato(
  db: BaseDeDatos,
  id: string,
  entrada: DisponibilidadEntrada,
): Promise<DisponibilidadPlato> {
  const { disponible } = disponibilidadEntradaSchema.parse(entrada);
  const [plato] = await db
    .update(platos)
    .set({ disponible })
    .where(eq(platos.id, id))
    .returning({ id: platos.id, disponible: platos.disponible });
  if (!plato) throw platoNoEncontrado();
  return plato;
}

export function registrarAlternarDisponibilidadPlato(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  app.patch(
    '/api/v1/admin/platos/:id/disponibilidad',
    { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') },
    (request) => {
      const { id } = parametroIdPlatoSchema.parse(request.params);
      return cambiarDisponibilidadPlato(db, id, request.body as DisponibilidadEntrada);
    },
  );
}
