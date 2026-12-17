/**
 * Un campo de formulario con su etiqueta y su mensaje de error, conectados
 * para los lectores de pantalla (aria-invalid + aria-describedby): quien no
 * ve la pantalla escucha "Precio, inválido, El precio debe ser mayor que cero".
 */
import type { ReactNode } from 'react';

export function atributosDeError(id: string, error: string | undefined) {
  return error ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-error` } : {};
}

export function claseDeCampo(error: string | undefined, extra = '') {
  return `w-full rounded-lg border bg-white px-3 py-2 ${error ? 'border-rose-500' : 'border-stone-300'} ${extra}`;
}

export function Campo({
  id,
  etiqueta,
  error,
  ayuda,
  children,
}: {
  id: string;
  etiqueta: string;
  error: string | undefined;
  ayuda?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1 text-xs text-stone-500">{ayuda}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
