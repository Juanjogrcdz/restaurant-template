import type { MenuPublico } from '@restaurante/shared';

interface Props {
  etiquetas: MenuPublico['etiquetas'];
  seleccionada: string | null;
  alCambiar: (slug: string | null) => void;
}

export function FiltrosEtiquetas({ etiquetas, seleccionada, alCambiar }: Props) {
  const opciones = [{ nombre: 'Todos', slug: null }, ...etiquetas];

  return (
    <div role="group" aria-label="Filtrar por etiqueta" className="flex flex-wrap gap-2">
      {opciones.map(({ nombre, slug }) => {
        const activa = slug === seleccionada;
        return (
          <button
            key={slug ?? 'todos'}
            type="button"
            aria-pressed={activa}
            onClick={() => alCambiar(slug)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${
              activa
                ? 'border-primario bg-primario text-sobre-primario'
                : 'border-stone-300 bg-white text-stone-700 hover:border-primario'
            }`}
          >
            {nombre}
          </button>
        );
      })}
    </div>
  );
}
