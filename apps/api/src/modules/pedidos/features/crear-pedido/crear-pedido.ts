/**
 * SLICE #7 — crear-pedido (público): POST /api/v1/pedidos
 *
 * Pasos (ESPECIFICACION §5):
 *   (a) Si el restaurante está cerrado → 409 RESTAURANTE_CERRADO.
 *   (b) Los platos deben existir y estar disponibles (vía catalogoContract).
 *   (c) El total se calcula en el SERVIDOR, en unidades mínimas, con el precio
 *       actual de la base de datos. El navegador nunca envía precios.
 *   (d) Se genera el código PED-XXXXX (reintenta si choca con uno existente).
 *   (e) Pedido y detalles se guardan en UNA transacción: o todo o nada.
 *   (f) Se devuelve el enlace wa.me con el mensaje listo.
 *
 * Este slice no toca tablas de otros módulos: pregunta por sus "ventanillas"
 * (contratos), que recibe ya construidos desde app.ts.
 */
import {
  calcularTotales,
  type CrearPedido,
  crearPedidoSchema,
  formatearPrecio,
  MAXIMO_UNIDADES_MINIMAS,
  type PedidoCreado,
} from '@restaurante/shared';
import type { FastifyInstance } from 'fastify';
import { detallePedidos, pedidos } from '../../../../db/schema/pedidos';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { env } from '../../../../shared/config/env';
import { esViolacionDeUnicidad } from '../../../../shared/db/errores-postgres';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { CatalogoContract } from '../../../catalogo/contracts/catalogo-contract';
import type { RestauranteContract } from '../../../restaurante/contracts/restaurante-contract';
import { generarCodigoCorto } from '../../domain/codigo-corto';
import { construirMensajeWhatsapp, construirUrlWhatsapp } from '../../domain/mensaje-whatsapp';

/** Colisiones seguidas antes de rendirse (con 28,6 millones de códigos, casi imposible). */
export const MAX_INTENTOS_CODIGO = 5;

export interface DependenciasCrearPedido {
  db: BaseDeDatos;
  restaurante: RestauranteContract;
  catalogo: CatalogoContract;
  /** Inyectable para probar las colisiones del código. */
  generarCodigo?: () => string;
}

export async function crearPedido(
  pedido: CrearPedido,
  { db, restaurante, catalogo, generarCodigo = generarCodigoCorto }: DependenciasCrearPedido,
): Promise<PedidoCreado> {
  // (a) Restaurante abierto
  if (!(await restaurante.estaAbiertoAhora())) {
    throw new ErrorDeAplicacion(
      409,
      'RESTAURANTE_CERRADO',
      'El restaurante está cerrado en este momento. Revisa el horario de atención.',
    );
  }

  // (b) Platos existentes y disponibles, con su precio ACTUAL
  const platos = await catalogo.buscarPlatosParaPedido(pedido.items.map((item) => item.platoId));
  const platoPorId = new Map(platos.map((plato) => [plato.id, plato]));

  const noEncontrados = pedido.items.filter((item) => !platoPorId.has(item.platoId));
  if (noEncontrados.length > 0) {
    throw new ErrorDeAplicacion(
      422,
      'PLATO_NO_ENCONTRADO',
      'Algunos platos de tu pedido ya no existen en el menú.',
      { platoIds: [...new Set(noEncontrados.map((item) => item.platoId))] },
    );
  }

  const agotados = platos.filter((plato) => !plato.disponible);
  if (agotados.length > 0) {
    throw new ErrorDeAplicacion(
      409,
      'PLATO_AGOTADO',
      `Ya no tenemos disponible: ${agotados.map((plato) => plato.nombre).join(', ')}.`,
      { platoIds: agotados.map((plato) => plato.id) },
    );
  }

  // (c) Total en el servidor. Cada línea "congela" el nombre y el precio de hoy:
  //     si mañana sube el precio, este pedido conserva el que el cliente aceptó.
  const lineas = pedido.items.map((item) => {
    const plato = platoPorId.get(item.platoId)!;
    return { ...item, nombre: plato.nombre, precioUnitario: plato.precio };
  });
  const { subtotales, total, totalUnidadesMinimas } = calcularTotales(lineas);
  if (totalUnidadesMinimas > MAXIMO_UNIDADES_MINIMAS) {
    throw new ErrorDeAplicacion(
      422,
      'TOTAL_EXCEDE_LIMITE',
      'El total del pedido es demasiado alto.',
    );
  }

  // Domicilio usa dirección; recoger en el local la descarta aunque venga
  const direccionEntrega = pedido.tipoEntrega === 'DOMICILIO' ? pedido.direccionEntrega! : null;

  // (d) + (e) Guardar con un código único
  const codigoCorto = await guardarConCodigoUnico(db, generarCodigo, async (tx, codigo) => {
    const [guardado] = await tx
      .insert(pedidos)
      .values({
        codigoCorto: codigo,
        nombreClienteTemporal: pedido.nombreCliente,
        telefonoContacto: pedido.telefonoContacto,
        tipoEntrega: pedido.tipoEntrega,
        direccionEntrega,
        notasGenerales: pedido.notasGenerales ?? null,
        totalCalculado: total,
      })
      .returning({ id: pedidos.id });

    await tx.insert(detallePedidos).values(
      lineas.map((linea) => ({
        pedidoId: guardado!.id,
        platoId: linea.platoId,
        nombrePlatoHistorico: linea.nombre,
        precioUnitarioHistorico: linea.precioUnitario,
        cantidad: linea.cantidad,
        notasPlato: linea.notas ?? null,
      })),
    );
  });

  // (f) Enlace de WhatsApp con el mensaje armado
  const venta = await restaurante.obtenerDatosDeVenta();
  const mensaje = construirMensajeWhatsapp({
    codigoCorto,
    nombreCliente: pedido.nombreCliente,
    tipoEntrega: pedido.tipoEntrega,
    direccionEntrega,
    notasGenerales: pedido.notasGenerales ?? null,
    items: lineas.map((linea, i) => ({
      nombre: linea.nombre,
      cantidad: linea.cantidad,
      subtotal: subtotales[i]!,
      notas: linea.notas ?? null,
    })),
    total,
    formatearDinero: (monto) => formatearPrecio(monto, venta.monedaCodigo, venta.formatoRegional),
  });

  return {
    codigoCorto,
    total,
    whatsappUrl: construirUrlWhatsapp(venta.telefonoWhatsapp, mensaje),
  };
}

/**
 * Ejecuta `guardar` en una transacción con un código nuevo. Si el código ya
 * existe (índice UNIQUE), la transacción se deshace entera y se intenta otra
 * vez con otro código. Comprobar antes con un SELECT no bastaría: entre la
 * consulta y el INSERT, otra petición podría tomar el mismo código.
 */
async function guardarConCodigoUnico(
  db: BaseDeDatos,
  generarCodigo: () => string,
  guardar: (tx: BaseDeDatos, codigo: string) => Promise<void>,
): Promise<string> {
  for (let intento = 1; intento <= MAX_INTENTOS_CODIGO; intento++) {
    const codigo = generarCodigo();
    try {
      await db.transaction((tx) => guardar(tx as unknown as BaseDeDatos, codigo));
      return codigo;
    } catch (error) {
      if (!esViolacionDeUnicidad(error, 'pedidos_codigo_corto_unico')) throw error;
    }
  }
  throw new Error(`No se pudo generar un código único en ${MAX_INTENTOS_CODIGO} intentos`);
}

export function registrarCrearPedido(
  app: FastifyInstance,
  dependencias: DependenciasCrearPedido,
): void {
  app.post(
    '/api/v1/pedidos',
    // Límite estricto (§5.1): evita llenar la base de datos de pedidos falsos
    { config: { rateLimit: { max: env.LIMITE_CREAR_PEDIDO_POR_MINUTO, timeWindow: '1 minute' } } },
    async (request, reply) => {
      // Datos inválidos → Zod lanza y el manejador central responde 400 VALIDACION
      const pedido = crearPedidoSchema.parse(request.body);
      const creado = await crearPedido(pedido, dependencias);
      return reply.code(201).send(creado);
    },
  );
}
