/**
 * Punto de entrada del módulo catálogo: registra sus rutas HTTP.
 * Solo lo usa app.ts (la "composición" de la aplicación).
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import { registrarListarMenuPublico } from './features/listar-menu-publico/listar-menu-publico';

export function registrarModuloCatalogo(app: FastifyInstance, dependencias: Dependencias): void {
  registrarListarMenuPublico(app, dependencias);
}
