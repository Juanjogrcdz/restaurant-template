import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AvisoDeEspera } from '../../shared/ui/AvisoDeEspera';
import { Esqueleto } from '../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../shared/ui/MensajeDeError';
import { consultaMenu } from './consulta-menu';
import { FiltrosEtiquetas } from './FiltrosEtiquetas';
import type { Moneda } from './formato-precio';
import { TarjetaPlato } from './TarjetaPlato';

/** `moneda` llega del perfil; mientras no llegue, se muestra el esqueleto. */
export function SeccionMenu({ moneda }: { moneda: Moneda | undefined }) {
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const menu = useQuery(consultaMenu(etiqueta));

  if (menu.isError && !menu.data) {
    return <MensajeDeError error={menu.error} alReintentar={() => void menu.refetch()} />;
  }

  if (!menu.data || !moneda) {
    return (
      <div className="space-y-4">
        <AvisoDeEspera cargando />
        <EsqueletoMenu />
      </div>
    );
  }

  const { categorias, etiquetas } = menu.data;

  return (
    <div className="space-y-6">
      <FiltrosEtiquetas etiquetas={etiquetas} seleccionada={etiqueta} alCambiar={setEtiqueta} />

      {/* Atenuado mientras llega el resultado de un filtro nuevo */}
      <div className={`space-y-8 transition-opacity ${menu.isPlaceholderData ? 'opacity-50' : ''}`}>
        {categorias.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
            No hay platos con esta etiqueta por ahora.
          </p>
        ) : (
          categorias.map((categoria) => (
            <section key={categoria.id} aria-labelledby={`categoria-${categoria.id}`}>
              <h3 id={`categoria-${categoria.id}`} className="mb-3 text-xl font-bold">
                {categoria.nombre}
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {categoria.platos.map((plato) => (
                  <TarjetaPlato key={plato.id} plato={plato} moneda={moneda} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function EsqueletoMenu() {
  return (
    <div role="status" className="space-y-6">
      {/* Las siluetas son invisibles para un lector de pantalla; esto es lo que oye */}
      <span className="sr-only">Cargando el menú…</span>
      <div className="flex gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Esqueleto key={i} className="h-8 w-24 rounded-full" />
        ))}
      </div>
      <Esqueleto className="h-7 w-40" />
      <div className="grid gap-3 md:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Esqueleto key={i} className="h-28 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}
