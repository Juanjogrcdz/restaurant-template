/**
 * Punto de entrada del módulo restaurante: registra sus rutas HTTP.
 * Solo lo usa app.ts (la "composición" de la aplicación).
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import { registrarObtenerPerfilRestaurante } from './features/obtener-perfil-restaurante/obtener-perfil-restaurante';

export function registrarModuloRestaurante(app: FastifyInstance, dependencias: Dependencias): void {
  registrarObtenerPerfilRestaurante(app, dependencias);
}
