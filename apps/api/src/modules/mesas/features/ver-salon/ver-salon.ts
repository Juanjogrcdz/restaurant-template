/**
 * SLICE #15 — ver-salon (ADMIN y OPERADOR)
 *   GET /api/v1/admin/salon
 *
 * La "foto" del salón: cada mesa suelta y cada unión, con su capacidad y su
 * estado, en el orden del salón. Es lo que dibuja el tablero, y lo que la app
 * vuelve a pedir cuando le avisan que algo cambió (ADR-24, fase 4).
 *
 * Las mesas retiradas no aparecen. Trae también las reservas PENDIENTES de
 * hoy (en la zona del restaurante), para tenerlas a la vista en el tablero.
 */
import type { Salon } from '@restaurante/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { reservas } from '../../../../db/schema/mesas';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import type { RestauranteContract } from '../../../restaurante/contracts/restaurante-contract';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { leerUnidades } from '../../consultas';
import { delDia, diaLocal, leerReservas } from '../../consultas-reservas';

export interface ContextoDelSalon {
  db: BaseDeDatos;
  reloj: () => Date;
  restaurante: RestauranteContract;
}

export async function verSalon({ db, reloj, restaurante }: ContextoDelSalon): Promise<Salon> {
  const [zona, ahora] = [await restaurante.obtenerZonaHoraria(), reloj()];
  const pendientesDeHoy = and(
    delDia(diaLocal(ahora, zona), zona),
    eq(reservas.estado, 'PENDIENTE'),
  )!;
  const [unidades, reservasDeHoy] = await Promise.all([
    leerUnidades(db),
    leerReservas(db, pendientesDeHoy, zona, ahora),
  ]);
  return { unidades, reservasDeHoy };
}

export function registrarVerSalon(
  app: FastifyInstance,
  { seguridad, ...ctx }: ContextoDelSalon & { seguridad: SeguridadContract },
): void {
  app.get('/api/v1/admin/salon', { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') }, () =>
    verSalon(ctx),
  );
}
