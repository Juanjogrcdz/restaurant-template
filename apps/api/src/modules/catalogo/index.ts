/**
 * Punto de entrada del módulo catálogo: registra sus rutas HTTP.
 * Solo lo usa app.ts (la "composición" de la aplicación).
 *
 * Recibe el contrato de seguridad ya construido: sus guardias protegen las
 * rutas del panel (/api/v1/admin/...).
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import type { SeguridadContract } from '../seguridad/contracts/seguridad-contract';
import { registrarAlternarDisponibilidadPlato } from './features/alternar-disponibilidad-plato/alternar-disponibilidad-plato';
import { registrarCrearOEditarPlato } from './features/crear-o-editar-plato/crear-o-editar-plato';
import { registrarGestionarCategorias } from './features/gestionar-categorias/gestionar-categorias';
import { registrarListarCatalogoAdmin } from './features/listar-catalogo-admin/listar-catalogo-admin';
import { registrarListarMenuPublico } from './features/listar-menu-publico/listar-menu-publico';

export interface ContratosParaCatalogo {
  seguridad: SeguridadContract;
}

export function registrarModuloCatalogo(
  app: FastifyInstance,
  dependencias: Dependencias,
  { seguridad }: ContratosParaCatalogo,
): void {
  const { db } = dependencias;
  registrarListarMenuPublico(app, dependencias);
  registrarListarCatalogoAdmin(app, { db, seguridad });
  registrarGestionarCategorias(app, { db, seguridad });
  registrarCrearOEditarPlato(app, { db, seguridad });
  registrarAlternarDisponibilidadPlato(app, { db, seguridad });
}
