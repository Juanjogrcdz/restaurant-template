/**
 * SLICE #15 — ver-salon (ADMIN y OPERADOR)
 *   GET /api/v1/admin/salon
 *
 * La "foto" del salón: cada mesa suelta y cada unión, con su capacidad y su
 * estado, en el orden del salón. Es lo que dibuja el tablero, y lo que la app
 * vuelve a pedir cuando le avisan que algo cambió (ADR-24, fase 4).
 *
 * Las mesas retiradas no aparecen. (Las reservas del día se agregan en la
 * fase 3.)
 */
import type { Salon } from '@restaurante/shared';
import type { FastifyInstance } from 'fastify';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import { leerUnidades } from '../../consultas';

export async function verSalon(db: BaseDeDatos): Promise<Salon> {
  return { unidades: await leerUnidades(db) };
}

export function registrarVerSalon(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  app.get('/api/v1/admin/salon', { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') }, () =>
    verSalon(db),
  );
}
