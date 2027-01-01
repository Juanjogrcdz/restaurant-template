/**
 * Punto de entrada del módulo mesas (App v1: salón, uniones, reservas y el
 * canal en vivo).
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
import {
  type OpcionesDelCanal,
  registrarSalonEnVivo,
} from './features/salon-en-vivo/salon-en-vivo';
import { registrarVerSalon } from './features/ver-salon/ver-salon';
import { crearCanalDelSalon } from './canal-del-salon';

/**
 * Las rutas que ESCRIBEN en el salón. Toda escritura exitosa de estas rutas
 * avisa al canal en vivo: se decide por prefijo para que una ruta nueva del
 * módulo avise sola (nadie tiene que acordarse de hacerlo).
 */
const RUTAS_DEL_SALON = /^\/api\/v1\/admin\/(mesas|uniones|reservas)(\/|$)/;
const METODOS_QUE_ESCRIBEN = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface ContratosParaMesas {
  seguridad: SeguridadContract;
  restaurante: RestauranteContract;
}

export function registrarModuloMesas(
  app: FastifyInstance,
  { db, reloj }: Dependencias,
  { seguridad, restaurante }: ContratosParaMesas,
  opcionesDelCanal?: OpcionesDelCanal,
): void {
  const canal = opcionesDelCanal?.canal ?? crearCanalDelSalon();

  // "onResponse" corre cuando la respuesta YA se envió: el caso de uso terminó
  // y su transacción está confirmada. Si se avisara antes, un dispositivo
  // podría pedir la foto y ver el salón todavía sin el cambio. Un 4xx no
  // cambió nada: no avisa. Un "doble toque" (200 sin cambios) sí avisa: pedir
  // la foto de más no hace daño.
  app.addHook('onResponse', async (request, reply) => {
    if (
      reply.statusCode < 300 &&
      METODOS_QUE_ESCRIBEN.has(request.method) &&
      RUTAS_DEL_SALON.test(request.routeOptions.url ?? '')
    ) {
      canal.avisar();
    }
  });

  registrarGestionarMesas(app, { db, seguridad });
  registrarVerSalon(app, { db, reloj, restaurante, seguridad });
  registrarGestionarReservas(app, { db, reloj, restaurante, seguridad });
  registrarCambiarEstadoUnidad(app, { db, seguridad });
  registrarUnirYSeparar(app, { db, seguridad });
  registrarSalonEnVivo(app, { seguridad, canal, reloj, opciones: opcionesDelCanal });
}
