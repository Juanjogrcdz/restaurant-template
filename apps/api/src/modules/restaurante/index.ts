/**
 * Punto de entrada del módulo restaurante: registra sus rutas HTTP.
 * Solo lo usa app.ts (la "composición" de la aplicación).
 *
 * Recibe el contrato de seguridad: sus guardias protegen la ruta del panel.
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import type { SeguridadContract } from '../seguridad/contracts/seguridad-contract';
import { registrarActualizarPerfilRestaurante } from './features/actualizar-perfil-restaurante/actualizar-perfil-restaurante';
import { registrarObtenerPerfilRestaurante } from './features/obtener-perfil-restaurante/obtener-perfil-restaurante';

export interface ContratosParaRestaurante {
  seguridad: SeguridadContract;
}

export function registrarModuloRestaurante(
  app: FastifyInstance,
  dependencias: Dependencias,
  { seguridad }: ContratosParaRestaurante,
): void {
  registrarObtenerPerfilRestaurante(app, dependencias);
  registrarActualizarPerfilRestaurante(app, dependencias, seguridad);
}
