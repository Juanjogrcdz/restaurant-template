/**
 * Campo para una contraseña NUEVA, con botón "Mostrar": el ADMIN tiene que
 * leerla para entregársela al empleado, pero por defecto queda oculta (alguien
 * puede estar mirando la pantalla del restaurante).
 */
import { LARGO_MINIMO_CONTRASENA } from '@restaurante/shared';
import { useState } from 'react';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';

export function CampoContrasena({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  autoFocus = false,
  ayuda = `Mínimo ${LARGO_MINIMO_CONTRASENA} caracteres. Una frase es más fácil de recordar: «pollo asado con papas». Entrégasela en persona.`,
}: {
  id: string;
  etiqueta: string;
  valor: string;
  alCambiar: (valor: string) => void;
  error: string | undefined;
  autoFocus?: boolean;
  ayuda?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Campo id={id} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <div className="flex gap-2">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={valor}
          onChange={(evento) => alCambiar(evento.target.value)}
          // Que el navegador no la autocomplete con una contraseña guardada
          // (y que el gestor de contraseñas ofrezca guardar la nueva)
          autoComplete="new-password"
          maxLength={200}
          autoFocus={autoFocus}
          {...atributosDeError(id, error)}
          className={claseDeCampo(error)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-controls={id}
          className="shrink-0 rounded-md border border-stone-300 px-3 text-sm hover:bg-stone-100"
        >
          Mostrar
        </button>
      </div>
    </Campo>
  );
}
