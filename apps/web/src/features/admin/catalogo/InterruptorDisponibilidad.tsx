/**
 * El botón "se acabó" de la cocina (slice #6). Lo pueden usar ADMIN y OPERADOR.
 *
 * Es un interruptor (role="switch"): un lector de pantalla anuncia
 * "Disponible: Bandeja paisa, interruptor, activado".
 */
import type { CatalogoAdmin, PlatoAdmin } from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { mensajeDeAccion } from '../errores-de-formulario';
import { cambiarDisponibilidad, consultaCatalogoAdmin } from './api-catalogo-admin';

export function InterruptorDisponibilidad({ plato }: { plato: PlatoAdmin }) {
  const consultas = useQueryClient();
  const cambio = useMutation({
    // Se envía el valor DESEADO (no "invierte"): tocar dos veces da lo mismo
    mutationFn: (disponible: boolean) => cambiarDisponibilidad(plato.id, disponible),
    onSuccess: ({ id, disponible }) => {
      // Se actualiza la caché con la respuesta, sin volver a pedir todo el catálogo
      consultas.setQueryData<CatalogoAdmin>(
        consultaCatalogoAdmin.queryKey,
        (catalogo) =>
          catalogo && {
            ...catalogo,
            categorias: catalogo.categorias.map((categoria) => ({
              ...categoria,
              platos: categoria.platos.map((p) => (p.id === id ? { ...p, disponible } : p)),
            })),
          },
      );
      void consultas.invalidateQueries({ queryKey: ['catalogo'] });
    },
  });

  const disponible = cambio.isPending ? (cambio.variables ?? plato.disponible) : plato.disponible;

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        role="switch"
        aria-checked={disponible}
        aria-label={`Disponible: ${plato.nombre}`}
        disabled={cambio.isPending}
        onClick={() => cambio.mutate(!plato.disponible)}
        className={`rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-60 ${
          disponible ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
        }`}
      >
        {disponible ? 'Disponible' : 'Agotado'}
      </button>
      {cambio.isError && (
        <p role="alert" className="mt-1 max-w-48 text-right text-xs text-rose-700">
          {mensajeDeAccion(cambio.error)}
        </p>
      )}
    </div>
  );
}
