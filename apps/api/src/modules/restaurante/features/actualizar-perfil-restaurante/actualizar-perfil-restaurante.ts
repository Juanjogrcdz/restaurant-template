/**
 * SLICE #2 — actualizar-perfil-restaurante (solo ADMIN)
 * PUT /api/v1/admin/restaurante
 *
 * Reemplaza de una vez los datos del local, el WhatsApp, los colores, la
 * moneda, la zona horaria, el formato regional y los 7 horarios. Responde con
 * el perfil tal como lo verá la tienda (el mismo del slice #1), incluido
 * `abiertoAhora` ya recalculado con el nuevo horario.
 *
 * Todo va en UNA transacción: o cambian los datos y los horarios, o nada. Un
 * horario guardado a medias podría dejar el local "cerrado" toda la semana.
 *
 * Los efectos son inmediatos: la tienda pide el perfil en cada visita y
 * crear-pedido consulta el WhatsApp y el horario en cada pedido (no hay caché
 * en el servidor). La web guarda los COLORES en localStorage para pintar
 * rápido, pero los actualiza apenas llega el perfil nuevo.
 *
 * Nota: las sesiones ya abiertas conservan su vencimiento aunque cambie la
 * zona horaria; las nuevas usan la nueva zona.
 */
import {
  type PerfilEntrada,
  type PerfilRestaurante,
  perfilEntradaSchema,
} from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { configuracionRestaurante, horarios } from '../../../../db/schema/restaurante';
import type { Dependencias } from '../../../../shared/dependencias';
import { enTransaccion } from '../../../../shared/db/transaccion';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { obtenerPerfilRestaurante } from '../obtener-perfil-restaurante/obtener-perfil-restaurante';

export async function actualizarPerfilRestaurante(
  { db, reloj }: Dependencias,
  entrada: PerfilEntrada,
): Promise<PerfilRestaurante> {
  const { horarios: turnos, ...datos } = perfilEntradaSchema.parse(entrada);

  await enTransaccion(db, async (tx) => {
    // "Upsert" de la ÚNICA fila (id = 1): si por alguna razón no existe (una
    // instalación sin seed), este mismo PUT la crea
    await tx
      .insert(configuracionRestaurante)
      .values({ id: 1, ...datos })
      .onConflictDoUpdate({ target: configuracionRestaurante.id, set: datos });

    await tx
      .insert(horarios)
      .values(turnos)
      .onConflictDoUpdate({
        target: horarios.diaSemana,
        set: {
          horaApertura: sql`excluded.hora_apertura`,
          horaCierre: sql`excluded.hora_cierre`,
          cerrado: sql`excluded.cerrado`,
        },
      });
  });

  return obtenerPerfilRestaurante({ db, reloj });
}

export function registrarActualizarPerfilRestaurante(
  app: FastifyInstance,
  dependencias: Dependencias,
  seguridad: SeguridadContract,
): void {
  app.put('/api/v1/admin/restaurante', { preHandler: seguridad.exigirRol('ADMIN') }, (request) =>
    actualizarPerfilRestaurante(dependencias, request.body as PerfilEntrada),
  );
}
