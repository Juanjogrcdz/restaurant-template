/**
 * Pantalla de operación: /admin/pedidos (ADMIN y OPERADOR, slices #9 y #10).
 * Lo que la cocina tiene abierto todo el día:
 *   - pestañas por estado ("Por atender" por defecto) y buscador (código o nombre);
 *   - se actualiza sola cada pocos segundos (llegan pedidos sin recargar);
 *   - "Cargar más" pide los más antiguos (cursor: nunca se repiten ni se saltan).
 */
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { consultaPerfilRestaurante } from '../../../shared/api/consultas';
import { Esqueleto } from '../../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../../shared/ui/MensajeDeError';
import { consultaPedidos, INTERVALO_REFRESCO_MS, type IdVista, VISTAS } from './api-pedidos';
import { TarjetaPedido } from './TarjetaPedido';
import { useValorRetrasado } from './usar-valor-retrasado';

const ESPERA_BUSQUEDA_MS = 300;

export function PaginaPedidos() {
  const idBuscador = useId();
  const [idVista, setIdVista] = useState<IdVista>('activos');
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const busqueda = useValorRetrasado(texto.trim(), ESPERA_BUSQUEDA_MS);
  const vista = VISTAS.find((v) => v.id === idVista) ?? VISTAS[0];

  const { data: perfil } = useQuery(consultaPerfilRestaurante);
  const pedidos = useInfiniteQuery({
    ...consultaPedidos({ estados: vista.estados, busqueda }),
    // Al cambiar de pestaña o búsqueda se sigue viendo la lista anterior
    // hasta que llega la nueva (sin parpadeo de esqueletos)
    placeholderData: keepPreviousData,
  });

  const lista = pedidos.data?.pages.flatMap((pagina) => pagina.pedidos) ?? [];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">Pedidos</h1>
        <p className="text-xs text-stone-500">
          Se actualiza sola cada {INTERVALO_REFRESCO_MS / 1000} segundos.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1">
          {VISTAS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === idVista}
              onClick={() => setIdVista(v.id)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                v.id === idVista
                  ? 'bg-acento text-sobre-acento'
                  : 'text-stone-700 hover:bg-stone-200'
              }`}
            >
              {v.nombre}
            </button>
          ))}
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor={idBuscador} className="sr-only">
            Buscar por código o nombre
          </label>
          <input
            id={idBuscador}
            type="search"
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            placeholder="Buscar por código o nombre"
            maxLength={100}
            className="w-full rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* Siempre presente: los lectores de pantalla anuncian lo que entre aquí */}
      <p role="status" className="text-sm text-emerald-800 empty:hidden">
        {aviso}
      </p>

      {pedidos.isPending || !perfil ? (
        <div className="space-y-3" aria-busy="true">
          <span className="sr-only">Cargando los pedidos…</span>
          <Esqueleto className="h-40" />
          <Esqueleto className="h-40" />
        </div>
      ) : pedidos.isError && lista.length === 0 ? (
        <MensajeDeError error={pedidos.error} alReintentar={() => void pedidos.refetch()} />
      ) : (
        <>
          {pedidos.isRefetchError && (
            // La lista que se ve es la última que llegó: se avisa que puede estar vieja
            <p role="alert" className="text-sm text-amber-800">
              No se pudo actualizar la lista; se muestra la última que llegó. Se reintentará sola.
            </p>
          )}
          {lista.length === 0 ? (
            <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-600">
              {busqueda
                ? `Ningún pedido coincide con «${busqueda}».`
                : vista.id === 'activos'
                  ? 'No hay pedidos por atender.'
                  : 'No hay pedidos aquí.'}
            </p>
          ) : (
            <ul aria-label="Lista de pedidos" className="space-y-3">
              {lista.map((pedido) => (
                <TarjetaPedido
                  key={pedido.id}
                  pedido={pedido}
                  perfil={perfil}
                  alCambiar={setAviso}
                />
              ))}
            </ul>
          )}
          {pedidos.hasNextPage && (
            <div className="text-center">
              <button
                type="button"
                disabled={pedidos.isFetchingNextPage}
                onClick={() => void pedidos.fetchNextPage()}
                className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm hover:bg-stone-100 disabled:opacity-60"
              >
                {pedidos.isFetchingNextPage ? 'Cargando…' : 'Cargar más pedidos'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
