/**
 * Punto de entrada del módulo mesas (App v1: salón, uniones y reservas).
 * Solo lo usa app.ts.
 *
 * Usa dos contratos: seguridad (los guardias y quién anota una reserva) y
 * restaurante (la zona horaria, para saber qué es "hoy"). No lee tablas de
 * otros módulos.
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import type { RestauranteContract } from '../restaurante/contracts/restaurante-contract';
import type { SeguridadContract } from '../seguridad/contracts/seguridad-contract';
import { registrarCambiarEstadoUnidad } from './features/cambiar-estado-unidad/cambiar-estado-unidad';
import { registrarGestionarMesas } from './features/gestionar-mesas/gestionar-mesas';
import { registrarGestionarReservas } from './features/gestionar-reservas/gestionar-reservas';
import { registrarUnirYSeparar } from './features/unir-y-separar/unir-y-separar';
import { registrarVerSalon } from './features/ver-salon/ver-salon';

export interface ContratosParaMesas {
  seguridad: SeguridadContract;
  restaurante: RestauranteContract;
}

export function registrarModuloMesas(
  app: FastifyInstance,
  { db, reloj }: Dependencias,
  { seguridad, restaurante }: ContratosParaMesas,
): void {
  registrarGestionarMesas(app, { db, seguridad });
  registrarVerSalon(app, { db, reloj, restaurante, seguridad });
  registrarGestionarReservas(app, { db, reloj, restaurante, seguridad });
  registrarCambiarEstadoUnidad(app, { db, seguridad });
  registrarUnirYSeparar(app, { db, seguridad });
}
