/** Crear o editar una categoría (slice #4, solo ADMIN). */
import { type CategoriaAdmin, categoriaEntradaSchema } from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';
import {
  type ErroresPorCampo,
  erroresDelServidor,
  erroresDeZod,
  mensajeDeAccion,
} from '../errores-de-formulario';
import { crearCategoria, editarCategoria, refrescarCatalogo } from './api-catalogo-admin';
import { BotonesFormulario } from './BotonesFormulario';

export function FormularioCategoria({
  categoria,
  alCerrar,
}: {
  /** null = categoría nueva */
  categoria: CategoriaAdmin | null;
  alCerrar: () => void;
}) {
  const consultas = useQueryClient();
  const [nombre, setNombre] = useState(categoria?.nombre ?? '');
  const [activa, setActiva] = useState(categoria?.activa ?? true);
  const [errores, setErrores] = useState<ErroresPorCampo>({});
  const id = `categoria-${categoria?.id ?? 'nueva'}`;

  const guardado = useMutation({
    mutationFn: (datos: { nombre: string; activa: boolean }) =>
      categoria ? editarCategoria(categoria.id, datos) : crearCategoria(datos),
    onSuccess: async () => {
      await refrescarCatalogo(consultas);
      alCerrar();
    },
    onError: (error) => setErrores(erroresDelServidor(error)),
  });

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (guardado.isPending) return;
    const validacion = categoriaEntradaSchema.safeParse({ nombre, activa });
    if (!validacion.success) {
      setErrores(erroresDeZod(validacion.error));
      return;
    }
    setErrores({});
    guardado.mutate(validacion.data);
  };

  return (
    <form
      onSubmit={alEnviar}
      noValidate
      aria-label={categoria ? `Editar categoría ${categoria.nombre}` : 'Nueva categoría'}
      className="space-y-3 rounded-lg border border-stone-300 bg-stone-50 p-4"
    >
      <Campo id={`${id}-nombre`} etiqueta="Nombre de la categoría" error={errores.nombre}>
        <input
          id={`${id}-nombre`}
          value={nombre}
          onChange={(evento) => setNombre(evento.target.value)}
          maxLength={80}
          autoFocus
          {...atributosDeError(`${id}-nombre`, errores.nombre)}
          className={claseDeCampo(errores.nombre)}
        />
      </Campo>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={activa}
          onChange={(evento) => setActiva(evento.target.checked)}
        />
        Visible en el menú
      </label>
      {!activa && (
        <p className="text-xs text-stone-600">
          Oculta: ni la categoría ni sus platos se ven en la tienda ni se pueden pedir.
        </p>
      )}
      {guardado.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {mensajeDeAccion(guardado.error)}
        </p>
      )}
      <BotonesFormulario guardando={guardado.isPending} alCancelar={alCerrar} />
    </form>
  );
}
