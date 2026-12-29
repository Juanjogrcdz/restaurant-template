/**
 * Punto de entrada del módulo mesas (App v1: salón y uniones; las reservas
 * llegan en la fase 3). Solo lo usa app.ts.
 *
 * Solo necesita el contrato de seguridad (para los guardias): no lee nada de
 * otros módulos.
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import type { SeguridadContract } from '../seguridad/contracts/seguridad-contract';
import { registrarCambiarEstadoUnidad } from './features/cambiar-estado-unidad/cambiar-estado-unidad';
import { registrarGestionarMesas } from './features/gestionar-mesas/gestionar-mesas';
import { registrarUnirYSeparar } from './features/unir-y-separar/unir-y-separar';
import { registrarVerSalon } from './features/ver-salon/ver-salon';

export interface ContratosParaMesas {
  seguridad: SeguridadContract;
}

export function registrarModuloMesas(
  app: FastifyInstance,
  { db }: Dependencias,
  { seguridad }: ContratosParaMesas,
): void {
  registrarGestionarMesas(app, { db, seguridad });
  registrarVerSalon(app, { db, seguridad });
  registrarCambiarEstadoUnidad(app, { db, seguridad });
  registrarUnirYSeparar(app, { db, seguridad });
}
