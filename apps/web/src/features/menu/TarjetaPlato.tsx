import { formatearPrecio, type Moneda, type PlatoPublico } from '@restaurante/shared';
import { cantidadDe } from '../carrito/carrito';
import { useCarrito } from '../carrito/ProveedorDeCarrito';
import { SelectorCantidad } from '../carrito/SelectorCantidad';

export function TarjetaPlato({ plato, moneda }: { plato: PlatoPublico; moneda: Moneda }) {
  const carrito = useCarrito();
  const cantidad = cantidadDe(carrito.lineas, plato.id);

  // Agotado: se apaga solo la imagen (decorativa). Bajar la opacidad de toda
  // la tarjeta dejaba el texto, incluida la etiqueta "Agotado", por debajo
  // del contraste mínimo de WCAG (auditoría en producción, Fase 4).
  const apagada = plato.disponible ? '' : 'opacity-50 grayscale';

  return (
    <article
      className={`flex gap-4 rounded-xl border border-stone-200 p-4 shadow-sm ${
        plato.disponible ? 'bg-white' : 'bg-stone-50'
      }`}
    >
      {plato.imagenUrl ? (
        <img
          src={plato.imagenUrl}
          alt=""
          loading="lazy"
          className={`size-20 shrink-0 rounded-lg object-cover ${apagada}`}
        />
      ) : (
        // Sin foto: la inicial del plato sobre el color de marca
        <div
          aria-hidden="true"
          className={`flex size-20 shrink-0 items-center justify-center rounded-lg bg-primario/15 text-2xl font-bold text-primario ${apagada}`}
        >
          {plato.nombre.charAt(0)}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-semibold">{plato.nombre}</h4>
          <p className="shrink-0 font-semibold">
            {formatearPrecio(plato.precio, moneda.monedaCodigo, moneda.formatoRegional)}
          </p>
        </div>
        {plato.descripcion && <p className="mt-1 text-sm text-stone-600">{plato.descripcion}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {!plato.disponible && (
            <span className="rounded-full bg-stone-800 px-2 py-0.5 text-xs font-semibold text-white">
              Agotado
            </span>
          )}
          {plato.etiquetas.map((etiqueta) => (
            <span
              key={etiqueta.slug}
              className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600"
            >
              {etiqueta.nombre}
            </span>
          ))}
        </div>

        {/* Un plato agotado se ve en el menú, pero no se puede pedir */}
        {plato.disponible && (
          <div className="mt-3 flex justify-end">
            {cantidad === 0 ? (
              <button
                type="button"
                onClick={() => carrito.agregar(plato.id)}
                aria-label={`Agregar ${plato.nombre} al pedido`}
                className="rounded-full bg-primario px-4 py-1.5 text-sm font-semibold text-sobre-primario hover:opacity-90"
              >
                Agregar
              </button>
            ) : (
              <SelectorCantidad
                nombre={plato.nombre}
                cantidad={cantidad}
                alCambiar={(nueva) => carrito.cambiarCantidad(plato.id, nueva)}
              />
            )}
          </div>
        )}
      </div>
    </article>
  );
}
