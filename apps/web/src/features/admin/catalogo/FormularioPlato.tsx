/**
 * Crear o editar un plato (slice #5, solo ADMIN).
 *
 * Se valida con el MISMO esquema que la API (platoEntradaSchema): "precio 0"
 * o "imagen http://" se avisan al instante. El servidor vuelve a validar todo.
 */
import { type CatalogoAdmin, type PlatoAdmin, platoEntradaSchema } from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';
import {
  type ErroresPorCampo,
  erroresDelServidor,
  erroresDeZod,
  mensajeDeAccion,
} from '../errores-de-formulario';
import { guardarPlato, refrescarCatalogo } from './api-catalogo-admin';
import { BotonesFormulario } from './BotonesFormulario';

interface Borrador {
  categoriaId: string;
  nombre: string;
  descripcion: string;
  precio: string;
  imagenUrl: string;
  etiquetas: string[];
}

export function FormularioPlato({
  plato,
  categoriaId,
  catalogo,
  alCerrar,
}: {
  /** null = plato nuevo */
  plato: PlatoAdmin | null;
  /** Categoría en la que se abrió el formulario. */
  categoriaId: number;
  catalogo: CatalogoAdmin;
  alCerrar: () => void;
}) {
  const consultas = useQueryClient();
  const [borrador, setBorrador] = useState<Borrador>({
    categoriaId: String(plato?.categoriaId ?? categoriaId),
    nombre: plato?.nombre ?? '',
    descripcion: plato?.descripcion ?? '',
    precio: plato?.precio ?? '',
    imagenUrl: plato?.imagenUrl ?? '',
    etiquetas: plato?.etiquetas ?? [],
  });
  const [errores, setErrores] = useState<ErroresPorCampo>({});
  const id = `plato-${plato?.id ?? 'nuevo'}`;

  const guardado = useMutation({
    mutationFn: (datos: Parameters<typeof guardarPlato>[1]) =>
      guardarPlato(plato?.id ?? null, datos),
    onSuccess: async () => {
      await refrescarCatalogo(consultas);
      alCerrar();
    },
    onError: (error) => setErrores(erroresDelServidor(error)),
  });

  const cambiar = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) => {
    setBorrador({ ...borrador, [campo]: valor });
    if (errores[campo]) setErrores({ ...errores, [campo]: undefined });
  };

  const alternarEtiqueta = (slug: string) =>
    cambiar(
      'etiquetas',
      borrador.etiquetas.includes(slug)
        ? borrador.etiquetas.filter((s) => s !== slug)
        : [...borrador.etiquetas, slug],
    );

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (guardado.isPending) return;
    const validacion = platoEntradaSchema.safeParse({
      ...borrador,
      categoriaId: Number(borrador.categoriaId),
    });
    if (!validacion.success) {
      setErrores(erroresDeZod(validacion.error));
      return;
    }
    setErrores({});
    guardado.mutate(validacion.data);
  };

  const campo = (nombre: keyof Borrador) => ({
    id: `${id}-${nombre}`,
    ...atributosDeError(`${id}-${nombre}`, errores[nombre]),
    className: claseDeCampo(errores[nombre]),
  });

  return (
    <form
      onSubmit={alEnviar}
      noValidate
      aria-label={plato ? `Editar ${plato.nombre}` : 'Nuevo plato'}
      className="space-y-3 rounded-lg border border-stone-300 bg-stone-50 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo id={`${id}-nombre`} etiqueta="Nombre" error={errores.nombre}>
          <input
            {...campo('nombre')}
            value={borrador.nombre}
            onChange={(evento) => cambiar('nombre', evento.target.value)}
            maxLength={120}
            autoFocus
          />
        </Campo>
        <Campo
          id={`${id}-precio`}
          etiqueta="Precio"
          error={errores.precio}
          ayuda="Sin separador de miles. Decimales con punto: 32000 o 9.50"
        >
          <input
            {...campo('precio')}
            value={borrador.precio}
            onChange={(evento) => cambiar('precio', evento.target.value)}
            inputMode="decimal"
          />
        </Campo>
        <Campo id={`${id}-categoriaId`} etiqueta="Categoría" error={errores.categoriaId}>
          <select
            {...campo('categoriaId')}
            value={borrador.categoriaId}
            onChange={(evento) => cambiar('categoriaId', evento.target.value)}
          >
            {catalogo.categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nombre}
                {categoria.activa ? '' : ' (oculta)'}
              </option>
            ))}
          </select>
        </Campo>
        <Campo
          id={`${id}-imagenUrl`}
          etiqueta="Enlace de la imagen (opcional)"
          error={errores.imagenUrl}
          ayuda="Un enlace https (por ejemplo, de Cloudinary)"
        >
          <input
            {...campo('imagenUrl')}
            value={borrador.imagenUrl}
            onChange={(evento) => cambiar('imagenUrl', evento.target.value)}
            type="url"
            inputMode="url"
          />
        </Campo>
      </div>
      <Campo id={`${id}-descripcion`} etiqueta="Descripción (opcional)" error={errores.descripcion}>
        <textarea
          {...campo('descripcion')}
          value={borrador.descripcion}
          onChange={(evento) => cambiar('descripcion', evento.target.value)}
          maxLength={500}
          rows={2}
        />
      </Campo>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Etiquetas</legend>
        <div className="flex flex-wrap gap-3">
          {catalogo.etiquetas.map((etiqueta) => (
            <label key={etiqueta.slug} className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={borrador.etiquetas.includes(etiqueta.slug)}
                onChange={() => alternarEtiqueta(etiqueta.slug)}
              />
              {etiqueta.nombre}
            </label>
          ))}
        </div>
        {errores.etiquetas && <p className="mt-1 text-sm text-rose-700">{errores.etiquetas}</p>}
      </fieldset>
      {guardado.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {mensajeDeAccion(guardado.error)}
        </p>
      )}
      <BotonesFormulario guardando={guardado.isPending} alCancelar={alCerrar} />
    </form>
  );
}
