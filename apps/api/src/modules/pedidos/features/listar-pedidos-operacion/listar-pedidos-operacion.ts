/**
 * SLICE #9 — listar-pedidos-operacion (ADMIN y OPERADOR)
 * GET /api/v1/admin/pedidos?estado=PENDIENTE_PAGO,EN_PROCESO&q=maria&limite=30&cursor=...
 *
 * La "comanda" del personal: pedidos del más reciente al más antiguo, con
 * TODOS los datos para atenderlos (teléfono, dirección, notas). Por eso es
 * privada (guardia de sesión) y no se guarda en caché (no-store, por prefijo).
 *
 * Decisiones:
 * - Búsqueda por código o nombre SIN importar tildes ni mayúsculas: en la
 *   cocina nadie escribe "Núñez" con tildes al apuro. Se usa translate() de
 *   PostgreSQL (funciona en cualquier hosting, sin instalar extensiones).
 * - Paginación por CURSOR ("los anteriores a este pedido"), no por número de
 *   página: con OFFSET, un pedido nuevo corre todo un puesto y se ve uno
 *   repetido o se salta otro.
 * - El cursor lleva la hora como TEXTO con microsegundos: PostgreSQL los
 *   guarda, pero un Date de JavaScript solo tiene milisegundos. Pasarlo por
 *   Date podría saltarse pedidos creados en el mismo milisegundo.
 */
import {
  calcularTotales,
  filtrosPedidosOperacionSchema,
  type ListaPedidosOperacion,
  type PedidoOperacion,
} from '@restaurante/shared';
import { and, asc, desc, inArray, or, type SQL, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { detallePedidos, pedidos } from '../../../../db/schema/pedidos';
import type { BaseDeDatos } from '../../../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';

// ─── Búsqueda sin tildes ──────────────────────────────────────────────────────
const CON_TILDE = 'áàäâãéèëêíìïîóòöôõúùüûñç';
const SIN_TILDE = 'aaaaaeeeeiiiiooooouuuunc';

const sinTildesSql = (columna: SQL | typeof pedidos.nombreClienteTemporal) =>
  sql`translate(lower(${columna}), ${CON_TILDE}, ${SIN_TILDE})`;

/** "María NÚÑEZ" → "maria nunez" (lo mismo que hace sinTildesSql en la BD). */
export const sinTildes = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** En LIKE, % y _ son comodines: buscar "%" no debe traer TODOS los pedidos. */
export const escaparLike = (texto: string) => texto.replace(/[\\%_]/g, '\\$&');

// ─── Cursor ───────────────────────────────────────────────────────────────────
// [hora de creación como texto de PostgreSQL, id] en base64url: opaco para la web
const cursorSchema = z.tuple([
  z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/),
  z.uuid(),
]);

const codificarCursor = (creadoEnTexto: string, id: string) =>
  Buffer.from(JSON.stringify([creadoEnTexto, id])).toString('base64url');

function decodificarCursor(cursor: string): [string, string] {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
  } catch {
    throw new ErrorDeAplicacion(
      400,
      'CURSOR_INVALIDO',
      'No se pudo continuar la lista. Vuelve a cargarla.',
    );
  }
}

// ─── Consulta ─────────────────────────────────────────────────────────────────
export async function listarPedidosOperacion(
  db: BaseDeDatos,
  parametros: unknown,
): Promise<ListaPedidosOperacion> {
  const { estado, q, limite, cursor } = filtrosPedidosOperacionSchema.parse(parametros);

  const condiciones: SQL[] = [];
  if (estado.length > 0) condiciones.push(inArray(pedidos.estado, estado));
  if (q) {
    const codigo = `%${escaparLike(q.toUpperCase().replace(/\s+/g, ''))}%`;
    const nombre = `%${escaparLike(sinTildes(q))}%`;
    condiciones.push(
      or(
        sql`${pedidos.codigoCorto} like ${codigo}`,
        sql`${sinTildesSql(pedidos.nombreClienteTemporal)} like ${nombre}`,
      )!,
    );
  }
  if (cursor) {
    const [creadoEn, id] = decodificarCursor(cursor);
    // Comparación de PAREJAS: primero por hora y, si empatan, por id
    condiciones.push(
      sql`(${pedidos.creadoEn}, ${pedidos.id}) < (${creadoEn}::timestamptz, ${id}::uuid)`,
    );
  }

  // Se pide UNO de más: si llega, hay página siguiente (sin contar todo)
  const filas = await db
    .select({
      id: pedidos.id,
      codigoCorto: pedidos.codigoCorto,
      estado: pedidos.estado,
      nombreCliente: pedidos.nombreClienteTemporal,
      telefonoContacto: pedidos.telefonoContacto,
      tipoEntrega: pedidos.tipoEntrega,
      direccionEntrega: pedidos.direccionEntrega,
      notasGenerales: pedidos.notasGenerales,
      total: pedidos.totalCalculado,
      creadoEn: pedidos.creadoEn,
      actualizadoEn: pedidos.actualizadoEn,
      creadoEnTexto: sql<string>`${pedidos.creadoEn}::text`,
    })
    .from(pedidos)
    .where(and(...condiciones))
    .orderBy(desc(pedidos.creadoEn), desc(pedidos.id))
    .limit(limite + 1);

  const pagina = filas.slice(0, limite);
  const ultimo = filas.length > limite ? pagina.at(-1) : undefined;

  // Los ítems de TODA la página en una sola consulta (no una por pedido: N+1)
  const lineas =
    pagina.length === 0
      ? []
      : await db
          .select({
            pedidoId: detallePedidos.pedidoId,
            nombre: detallePedidos.nombrePlatoHistorico,
            cantidad: detallePedidos.cantidad,
            precioUnitario: detallePedidos.precioUnitarioHistorico,
            notas: detallePedidos.notasPlato,
          })
          .from(detallePedidos)
          .where(
            inArray(
              detallePedidos.pedidoId,
              pagina.map((p) => p.id),
            ),
          )
          .orderBy(asc(detallePedidos.nombrePlatoHistorico));

  const lineasPorPedido = new Map<string, typeof lineas>();
  for (const linea of lineas) {
    const delPedido = lineasPorPedido.get(linea.pedidoId) ?? [];
    delPedido.push(linea);
    lineasPorPedido.set(linea.pedidoId, delPedido);
  }

  return {
    pedidos: pagina.map(({ creadoEnTexto: _, ...pedido }): PedidoOperacion => {
      const suyas = lineasPorPedido.get(pedido.id) ?? [];
      const { subtotales } = calcularTotales(suyas);
      return {
        ...pedido,
        items: suyas.map(({ nombre, cantidad, precioUnitario, notas }, i) => ({
          nombre,
          cantidad,
          precioUnitario,
          subtotal: subtotales[i]!,
          notas,
        })),
        creadoEn: pedido.creadoEn.toISOString(),
        actualizadoEn: pedido.actualizadoEn.toISOString(),
      };
    }),
    siguienteCursor: ultimo ? codificarCursor(ultimo.creadoEnTexto, ultimo.id) : null,
  };
}

export function registrarListarPedidosOperacion(
  app: FastifyInstance,
  { db, seguridad }: { db: BaseDeDatos; seguridad: SeguridadContract },
): void {
  app.get(
    '/api/v1/admin/pedidos',
    { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') },
    (request) => listarPedidosOperacion(db, request.query),
  );
}
