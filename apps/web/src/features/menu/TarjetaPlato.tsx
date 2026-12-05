import type { PlatoPublico } from '@restaurante/shared';
import { formatearPrecio, type Moneda } from './formato-precio';

export function TarjetaPlato({ plato, moneda }: { plato: PlatoPublico; moneda: Moneda }) {
  return (
    <article
      className={`flex gap-4 rounded-xl border border-stone-200 bg-white p-4 shadow-sm ${
        plato.disponible ? '' : 'opacity-60'
      }`}
    >
      {plato.imagenUrl ? (
        <img
          src={plato.imagenUrl}
          alt=""
          loading="lazy"
          className="size-20 shrink-0 rounded-lg object-cover"
        />
      ) : (
        // Sin foto: la inicial del plato sobre el color de marca
        <div
          aria-hidden="true"
          className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-primario/15 text-2xl font-bold text-primario"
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
      </div>
    </article>
  );
}
