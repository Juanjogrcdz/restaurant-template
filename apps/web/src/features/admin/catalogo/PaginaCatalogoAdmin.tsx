/**
 * Pantalla del catálogo en el panel: /admin/catalogo
 *
 * - ADMIN y OPERADOR: ven todo y marcan platos como agotados.
 * - Solo ADMIN: crea y edita categorías y platos, y cambia el orden.
 *
 * Los botones de ADMIN simplemente no se dibujan para el OPERADOR. Si alguien
 * los "fabricara" desde la consola, la API respondería 403 igual.
 */
import { type CatalogoAdmin, formatearPrecio, type PlatoAdmin } from '@restaurante/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { consultaPerfilRestaurante } from '../../../shared/api/consultas';
import { consultaSesion } from '../../../shared/api/sesion';
import { Esqueleto } from '../../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../../shared/ui/MensajeDeError';
import { mensajeDeAccion } from '../errores-de-formulario';
import {
  consultaCatalogoAdmin,
  refrescarCatalogo,
  reordenarCategorias,
} from './api-catalogo-admin';
import { FormularioCategoria } from './FormularioCategoria';
import { FormularioPlato } from './FormularioPlato';
import { InterruptorDisponibilidad } from './InterruptorDisponibilidad';

type Categoria = CatalogoAdmin['categorias'][number];

/** Qué formulario está abierto (uno a la vez). */
type Editor =
  | { tipo: 'categoria'; categoria: Categoria | null }
  | { tipo: 'plato'; plato: PlatoAdmin | null; categoriaId: number }
  | null;

const botonSecundario =
  'rounded-md border border-stone-300 bg-white px-2.5 py-1 text-sm hover:bg-stone-100 disabled:opacity-40';

export function PaginaCatalogoAdmin() {
  const consultas = useQueryClient();
  const catalogo = useQuery(consultaCatalogoAdmin);
  const { data: perfil } = useQuery(consultaPerfilRestaurante);
  const { data: sesion } = useQuery(consultaSesion);
  const esAdmin = sesion?.rol === 'ADMIN';
  const [editor, setEditor] = useState<Editor>(null);

  const reorden = useMutation({
    mutationFn: reordenarCategorias,
    // Con éxito o con error (p. ej. alguien creó una categoría en otra
    // pestaña: 422 ORDEN_INCOMPLETO), se recarga para mostrar el orden real
    onSettled: () => refrescarCatalogo(consultas),
  });

  if (catalogo.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <span className="sr-only">Cargando el catálogo…</span>
        <Esqueleto className="h-8 w-40" />
        <Esqueleto className="h-32" />
        <Esqueleto className="h-32" />
      </div>
    );
  }
  if (catalogo.isError) {
    return <MensajeDeError error={catalogo.error} alReintentar={() => void catalogo.refetch()} />;
  }

  const { categorias, etiquetas } = catalogo.data;
  const nombreDeEtiqueta = new Map(etiquetas.map((etiqueta) => [etiqueta.slug, etiqueta.nombre]));
  const cerrar = () => setEditor(null);
  const precio = (valor: string) =>
    perfil ? formatearPrecio(valor, perfil.monedaCodigo, perfil.formatoRegional) : valor;

  const mover = (indice: number, desplazamiento: -1 | 1) => {
    const ids = categorias.map((categoria) => categoria.id);
    const destino = indice + desplazamiento;
    [ids[indice], ids[destino]] = [ids[destino]!, ids[indice]!];
    reorden.mutate(ids);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Catálogo</h1>
          <p className="text-sm text-stone-600">
            {esAdmin
              ? 'Organiza categorías y platos, y marca lo que se acabó.'
              : 'Marca los platos que se acabaron y los que vuelven a estar disponibles.'}
          </p>
        </div>
        {esAdmin && (
          <button
            type="button"
            onClick={() => setEditor({ tipo: 'categoria', categoria: null })}
            className="rounded-md bg-primario px-4 py-2 text-sm font-medium text-sobre-primario hover:opacity-90"
          >
            Nueva categoría
          </button>
        )}
      </div>

      {editor?.tipo === 'categoria' && editor.categoria === null && (
        <FormularioCategoria categoria={null} alCerrar={cerrar} />
      )}
      {reorden.isError && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {mensajeDeAccion(reorden.error)}
        </p>
      )}
      {categorias.length === 0 && (
        <p className="rounded-lg border border-dashed border-stone-300 p-8 text-center text-stone-600">
          Todavía no hay categorías. {esAdmin && 'Crea la primera con “Nueva categoría”.'}
        </p>
      )}

      {categorias.map((categoria, indice) => (
        <section
          key={categoria.id}
          aria-labelledby={`categoria-${categoria.id}-titulo`}
          className="rounded-xl border border-stone-200 bg-white"
        >
          <div className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-4 py-3">
            <h2 id={`categoria-${categoria.id}-titulo`} className="text-lg font-semibold">
              {categoria.nombre}
            </h2>
            {!categoria.activa && (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-stone-700">
                Oculta
              </span>
            )}
            <span className="text-sm text-stone-500">
              {categoria.platos.length} {categoria.platos.length === 1 ? 'plato' : 'platos'}
            </span>
            {esAdmin && (
              <div className="ml-auto flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-label={`Subir ${categoria.nombre}`}
                  disabled={indice === 0 || reorden.isPending}
                  onClick={() => mover(indice, -1)}
                  className={botonSecundario}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Bajar ${categoria.nombre}`}
                  disabled={indice === categorias.length - 1 || reorden.isPending}
                  onClick={() => mover(indice, 1)}
                  className={botonSecundario}
                >
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`Editar categoría ${categoria.nombre}`}
                  onClick={() => setEditor({ tipo: 'categoria', categoria })}
                  className={botonSecundario}
                >
                  Editar
                </button>
                <button
                  type="button"
                  aria-label={`Agregar plato a ${categoria.nombre}`}
                  onClick={() =>
                    setEditor({ tipo: 'plato', plato: null, categoriaId: categoria.id })
                  }
                  className={botonSecundario}
                >
                  + Plato
                </button>
              </div>
            )}
          </div>

          <div className="space-y-3 px-4 py-3 empty:hidden">
            {editor?.tipo === 'categoria' && editor.categoria?.id === categoria.id && (
              <FormularioCategoria categoria={categoria} alCerrar={cerrar} />
            )}
            {editor?.tipo === 'plato' &&
              editor.plato === null &&
              editor.categoriaId === categoria.id && (
                <FormularioPlato
                  plato={null}
                  categoriaId={categoria.id}
                  catalogo={catalogo.data}
                  alCerrar={cerrar}
                />
              )}
          </div>

          {categoria.platos.length > 0 && (
            <ul className="divide-y divide-stone-100">
              {categoria.platos.map((plato) => (
                <li key={plato.id} className="px-4 py-3">
                  {editor?.tipo === 'plato' && editor.plato?.id === plato.id ? (
                    <FormularioPlato
                      plato={plato}
                      categoriaId={categoria.id}
                      catalogo={catalogo.data}
                      alCerrar={cerrar}
                    />
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{plato.nombre}</p>
                        <p className="text-sm text-stone-600">
                          {precio(plato.precio)}
                          {plato.etiquetas.length > 0 &&
                            ` · ${plato.etiquetas.map((slug) => nombreDeEtiqueta.get(slug) ?? slug).join(', ')}`}
                        </p>
                      </div>
                      {esAdmin && (
                        <button
                          type="button"
                          aria-label={`Editar ${plato.nombre}`}
                          onClick={() =>
                            setEditor({ tipo: 'plato', plato, categoriaId: categoria.id })
                          }
                          className={botonSecundario}
                        >
                          Editar
                        </button>
                      )}
                      <InterruptorDisponibilidad plato={plato} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
