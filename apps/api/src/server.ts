// Punto de entrada temporal (Fase 0, parte 1): solo comprueba que la API
// consume el paquete compartido. En la parte 2 se reemplaza por Fastify.
import { ESTADOS_PEDIDO, type EstadoPedido } from '@restaurante/shared';

const estadoInicial: EstadoPedido = 'PENDIENTE_PAGO';

console.log(`[api] Estado inicial de un pedido: ${estadoInicial}`);
console.log(`[api] Estados disponibles: ${ESTADOS_PEDIDO.join(', ')}`);
