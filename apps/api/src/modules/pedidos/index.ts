/**
 * Punto de entrada del módulo pedidos: registra sus rutas HTTP.
 * Solo lo usa app.ts (la "composición" de la aplicación).
 *
 * Recibe los CONTRATOS de catálogo y restaurante ya construidos: el módulo no
 * sabe cómo se fabrican, solo qué preguntas puede hacerles.
 */
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../shared/dependencias';
import type { CatalogoContract } from '../catalogo/contracts/catalogo-contract';
import type { RestauranteContract } from '../restaurante/contracts/restaurante-contract';
import type { SeguridadContract } from '../seguridad/contracts/seguridad-contract';
import { registrarCambiarEstadoPedido } from './features/cambiar-estado-pedido/cambiar-estado-pedido';
import { registrarConsultarEstadoPedido } from './features/consultar-estado-pedido/consultar-estado-pedido';
import { registrarCrearPedido } from './features/crear-pedido/crear-pedido';
import { registrarListarPedidosOperacion } from './features/listar-pedidos-operacion/listar-pedidos-operacion';

export interface ContratosParaPedidos {
  restaurante: RestauranteContract;
  catalogo: CatalogoContract;
  seguridad: SeguridadContract;
}

export function registrarModuloPedidos(
  app: FastifyInstance,
  { db }: Dependencias,
  contratos: ContratosParaPedidos,
): void {
  registrarCrearPedido(app, { db, ...contratos });
  registrarConsultarEstadoPedido(app, { db });
  registrarCambiarEstadoPedido(app, { db, seguridad: contratos.seguridad });
  registrarListarPedidosOperacion(app, { db, seguridad: contratos.seguridad });
}
