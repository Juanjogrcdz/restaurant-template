/**
 * Un pedido como lo atiende la cocina: quién, qué, cómo se entrega, y UN BOTÓN
 * POR CADA FLECHA de la máquina de estados compartida (no hay botón para un
 * cambio que la API rechazaría).
 *
 * Concurrencia: el botón envía `desde` = el estado que ESTA pantalla muestra.
 * Si otra persona lo cambió entretanto, la API responde 409
 * PEDIDO_DESACTUALIZADO; aquí se muestra su mensaje y se recarga la lista, así
 * los botones se redibujan con el estado real.
 */
import {
  esEstadoFinal,
  type EstadoPedido,
  formatearPrecio,
  type PedidoOperacion,
  type PerfilRestaurante,
  siguientesEstados,
} from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { mensajeDeAccion } from '../errores-de-formulario';
import {
  ACCION_HACIA,
  COLOR_ESTADO,
  cambiarEstadoPedido,
  NOMBRE_ESTADO,
  refrescarPedidos,
} from './api-pedidos';

const botonSecundario =
  'rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm hover:bg-stone-100 disabled:opacity-40';
const botonPrincipal =
  'rounded-md bg-primario px-3 py-1.5 text-sm font-medium text-sobre-primario hover:opacity-90 disabled:opacity-40';

/** Errores que significan "lo que ves ya no es la realidad": hay que recargar. */
const CODIGOS_DE_DESFASE = new Set([
  'PEDIDO_DESACTUALIZADO',
  'TRANSICION_INVALIDA',
  'PEDIDO_NO_ENCONTRADO',
]);

export function TarjetaPedido({
  pedido,
  perfil,
  alCambiar,
}: {
  pedido: PedidoOperacion;
  perfil: PerfilRestaurante;
  /** Para el aviso general ("PED-X: Pagado"), que sobrevive aunque la tarjeta salga de la vista. */
  alCambiar: (aviso: string) => void;
}) {
  const consultas = useQueryClient();
  const idCodigo = useId();
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);

  const cambio = useMutation({
    mutationFn: (estado: EstadoPedido) =>
      cambiarEstadoPedido(pedido.id, { desde: pedido.estado, estado }),
    onSuccess: async (resultado) => {
      setConfirmandoCancelar(false);
      alCambiar(`${resultado.codigoCorto}: ${NOMBRE_ESTADO[resultado.estado]}.`);
      await refrescarPedidos(consultas);
    },
    onError: async (error) => {
      setConfirmandoCancelar(false);
      if (error instanceof ErrorDeApi && CODIGOS_DE_DESFASE.has(error.codigo)) {
        await refrescarPedidos(consultas);
      }
    },
  });

  const cambiarA = (estado: EstadoPedido) => {
    if (cambio.isPending) return;
    cambio.mutate(estado);
  };

  const precio = (monto: string) =>
    formatearPrecio(monto, perfil.monedaCodigo, perfil.formatoRegional);
  // La hora en la zona del RESTAURANTE, no la del navegador
  const hora = new Intl.DateTimeFormat(perfil.formatoRegional, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: perfil.zonaHoraria,
  }).format(new Date(pedido.creadoEn));

  const siguientes = siguientesEstados(pedido.estado);
  const avances = siguientes.filter((e) => e !== 'CANCELADO');
  const sePuedeCancelar = siguientes.includes('CANCELADO');

  return (
    <li
      aria-labelledby={idCodigo}
      className="space-y-3 rounded-lg border border-stone-200 bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span id={idCodigo} className="font-mono text-lg font-bold">
              {pedido.codigoCorto}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_ESTADO[pedido.estado]}`}
            >
              {NOMBRE_ESTADO[pedido.estado]}
            </span>
          </p>
          <p className="text-xs text-stone-500">
            <time dateTime={pedido.creadoEn}>{hora}</time>
          </p>
        </div>
        <p className="text-lg font-semibold">{precio(pedido.total)}</p>
      </div>

      <div className="grid gap-1 text-sm sm:grid-cols-2">
        <p className="break-words">
          <strong>{pedido.nombreCliente}</strong> ·{' '}
          <a href={`tel:${pedido.telefonoContacto.replace(/[^\d+]/g, '')}`} className="underline">
            {pedido.telefonoContacto}
          </a>
        </p>
        <p className="break-words">
          {pedido.tipoEntrega === 'DOMICILIO' ? (
            <>
              <strong>Domicilio:</strong> {pedido.direccionEntrega}
            </>
          ) : (
            <strong>Recoge en el local</strong>
          )}
        </p>
      </div>

      <ul aria-label={`Platos de ${pedido.codigoCorto}`} className="space-y-1 text-sm">
        {pedido.items.map((item, posicion) => (
          // El mismo plato puede repetirse con notas distintas: la posición es la identidad
          <li key={posicion} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">
              <strong>{item.cantidad}×</strong> {item.nombre}
              {item.notas && <span className="block text-xs text-stone-500">“{item.notas}”</span>}
            </span>
            <span className="shrink-0 text-stone-600">{precio(item.subtotal)}</span>
          </li>
        ))}
      </ul>

      {pedido.notasGenerales && (
        <p className="rounded-md bg-amber-50 p-2 text-sm break-words">
          <strong>Nota:</strong> {pedido.notasGenerales}
        </p>
      )}

      {!esEstadoFinal(pedido.estado) && !confirmandoCancelar && (
        <div className="flex flex-wrap gap-2">
          {avances.map((estado) => (
            <button
              key={estado}
              type="button"
              disabled={cambio.isPending}
              onClick={() => cambiarA(estado)}
              className={botonPrincipal}
            >
              {ACCION_HACIA[estado]}
            </button>
          ))}
          {sePuedeCancelar && (
            <button
              type="button"
              disabled={cambio.isPending}
              onClick={() => {
                cambio.reset();
                setConfirmandoCancelar(true);
              }}
              className={`${botonSecundario} ml-auto`}
            >
              {ACCION_HACIA.CANCELADO}
            </button>
          )}
        </div>
      )}

      {confirmandoCancelar && (
        // Cancelar es FINAL (no hay flecha de vuelta): se pide confirmación
        <div
          role="group"
          aria-label={`Confirmar cancelar ${pedido.codigoCorto}`}
          className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm"
        >
          <p>
            ¿Cancelar <strong>{pedido.codigoCorto}</strong> de {pedido.nombreCliente}? No se puede
            deshacer.
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              className={botonSecundario}
              onClick={() => setConfirmandoCancelar(false)}
            >
              No, volver
            </button>
            <button
              type="button"
              disabled={cambio.isPending}
              onClick={() => cambiarA('CANCELADO')}
              className="rounded-md bg-rose-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
            >
              Sí, cancelar
            </button>
          </div>
        </div>
      )}

      {cambio.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {mensajeDeAccion(cambio.error)}
        </p>
      )}
    </li>
  );
}
