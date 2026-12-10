/**
 * Panel lateral (abajo en el celular) con el detalle del pedido.
 * Accesible: role="dialog", se cierra con Escape y el foco entra al abrirlo.
 */
import { formatearPrecio, type Moneda } from '@restaurante/shared';
import { type ReactNode, useEffect, useRef } from 'react';
import type { ResumenCarrito } from './carrito';
import { useCarrito } from './ProveedorDeCarrito';
import { SelectorCantidad } from './SelectorCantidad';

export function PanelCarrito({
  resumen,
  moneda,
  abiertoAhora,
  alCerrar,
  pie,
}: {
  resumen: ResumenCarrito;
  moneda: Moneda;
  abiertoAhora: boolean;
  alCerrar: () => void;
  /** Acciones al final del panel (p. ej. "Continuar"). */
  pie?: ReactNode;
}) {
  const carrito = useCarrito();
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const precio = (monto: string) =>
    formatearPrecio(monto, moneda.monedaCodigo, moneda.formatoRegional);

  useEffect(() => {
    botonCerrar.current?.focus();
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') alCerrar();
    };
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [alCerrar]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-stretch sm:justify-end">
      {/* Fondo oscuro: clic fuera del panel = cerrar */}
      <div aria-hidden="true" className="absolute inset-0 bg-black/40" onClick={alCerrar} />

      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-carrito"
        className="relative flex max-h-[90vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-none sm:max-w-md sm:rounded-none"
      >
        <header className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <h2 id="titulo-carrito" className="text-lg font-bold">
            Tu pedido
          </h2>
          <button
            ref={botonCerrar}
            type="button"
            onClick={alCerrar}
            aria-label="Cerrar el pedido"
            className="rounded-full px-2 text-2xl leading-none text-stone-500 hover:bg-stone-100"
          >
            ×
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {!abiertoAhora && (
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Estamos cerrados en este momento. Puedes armar tu pedido, pero solo podrás enviarlo en
              el horario de atención.
            </p>
          )}

          {resumen.lineas.length === 0 ? (
            <p className="py-8 text-center text-stone-500">Tu pedido está vacío.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {resumen.lineas.map((linea) => (
                <li key={linea.platoId} className="space-y-2 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`font-semibold ${linea.disponible ? '' : 'text-stone-400'}`}>
                        {linea.nombre}
                      </p>
                      {linea.disponible ? (
                        <p className="text-sm text-stone-500">{precio(linea.precio)} c/u</p>
                      ) : (
                        <p className="text-sm font-semibold text-rose-700">
                          No disponible: quítalo para continuar
                        </p>
                      )}
                    </div>
                    {linea.disponible && (
                      <p className="shrink-0 font-semibold">{precio(linea.subtotal)}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    {linea.disponible ? (
                      <SelectorCantidad
                        nombre={linea.nombre}
                        cantidad={linea.cantidad}
                        alCambiar={(cantidad) => carrito.cambiarCantidad(linea.platoId, cantidad)}
                      />
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => carrito.quitar(linea.platoId)}
                      aria-label={`Quitar ${linea.nombre} del pedido`}
                      className="text-sm text-stone-500 underline hover:text-stone-800"
                    >
                      Quitar
                    </button>
                  </div>

                  {linea.disponible && (
                    <input
                      type="text"
                      value={linea.notas ?? ''}
                      onChange={(evento) =>
                        carrito.cambiarNotas(linea.platoId, evento.target.value)
                      }
                      maxLength={255}
                      placeholder="Nota para la cocina (opcional)"
                      aria-label={`Nota para ${linea.nombre}`}
                      className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-sm"
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="space-y-3 border-t border-stone-200 px-5 py-4">
          <div className="flex items-center justify-between text-lg font-bold">
            <span>Total</span>
            <span>{precio(resumen.total)}</span>
          </div>
          {pie}
        </footer>
      </section>
    </div>
  );
}
