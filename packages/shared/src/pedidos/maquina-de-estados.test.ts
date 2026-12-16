/**
 * La tabla de la especificación (§4.4) copiada AQUÍ a mano, como "oráculo"
 * independiente: si alguien cambia TRANSICIONES_PEDIDO por error, esta prueba
 * no se "actualiza sola" y lo delata. Se revisan las 25 combinaciones.
 */
import { describe, expect, it } from 'vitest';
import { ESTADOS_PEDIDO, type EstadoPedido } from '../types/enums';
import { esEstadoFinal, puedeTransicionar, siguientesEstados } from './maquina-de-estados';

const PERMITIDAS_SEGUN_LA_ESPECIFICACION = new Set([
  'PENDIENTE_PAGO→EN_PROCESO',
  'PENDIENTE_PAGO→PAGADO',
  'PENDIENTE_PAGO→CANCELADO',
  'EN_PROCESO→PAGADO',
  'EN_PROCESO→CANCELADO',
  'PAGADO→ENTREGADO',
]);

const todasLasParejas = ESTADOS_PEDIDO.flatMap((desde) =>
  ESTADOS_PEDIDO.map((hacia) => [desde, hacia] as [EstadoPedido, EstadoPedido]),
);

describe('Máquina de estados del pedido', () => {
  it.each(todasLasParejas)('%s → %s', (desde, hacia) => {
    expect(puedeTransicionar(desde, hacia)).toBe(
      PERMITIDAS_SEGUN_LA_ESPECIFICACION.has(`${desde}→${hacia}`),
    );
  });

  it('ningún estado puede "pasar" a sí mismo (no es una transición)', () => {
    for (const estado of ESTADOS_PEDIDO) expect(puedeTransicionar(estado, estado)).toBe(false);
  });

  it('solo ENTREGADO y CANCELADO son finales', () => {
    expect(ESTADOS_PEDIDO.filter(esEstadoFinal)).toEqual(['ENTREGADO', 'CANCELADO']);
  });

  it('un pedido PAGADO ya no se puede cancelar (sería un reembolso)', () => {
    expect(siguientesEstados('PAGADO')).toEqual(['ENTREGADO']);
  });

  it('todo pedido puede llegar a un estado final desde PENDIENTE_PAGO', () => {
    // Recorrido del grafo: ningún estado queda "atrapado" sin salida
    const alcanzables = new Set<EstadoPedido>(['PENDIENTE_PAGO']);
    for (const estado of alcanzables) siguientesEstados(estado).forEach((s) => alcanzables.add(s));
    expect([...alcanzables].sort()).toEqual([...ESTADOS_PEDIDO].sort());
  });
});
