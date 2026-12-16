/**
 * Una persona del equipo con sus acciones: cambiar rol, desactivar/reactivar
 * y restablecer la contraseña. En la fila propia no hay acciones: la API
 * respondería 409 NO_PUEDES_MODIFICARTE (así siempre queda un ADMIN).
 */
import {
  type CambioUsuario,
  ROLES_ADMIN,
  type RolAdmin,
  restablecerContrasenaSchema,
  type UsuarioPanel,
} from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useId, useState } from 'react';
import { BotonesFormulario } from '../catalogo/BotonesFormulario';
import { erroresDeZod, mensajeDeAccion } from '../errores-de-formulario';
import {
  cambiarUsuario,
  NOMBRE_DE_ROL,
  refrescarEquipo,
  restablecerContrasena,
} from './api-equipo';
import { CampoContrasena } from './CampoContrasena';

const botonSecundario =
  'rounded-md border border-stone-300 bg-white px-2.5 py-1 text-sm hover:bg-stone-100 disabled:opacity-40';

type Panel = 'confirmarDesactivar' | 'contrasena' | null;

export function FilaUsuario({ usuario, esUsted }: { usuario: UsuarioPanel; esUsted: boolean }) {
  const consultas = useQueryClient();
  const idNombre = useId();
  const [panel, setPanel] = useState<Panel>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cambio = useMutation({
    mutationFn: (datos: CambioUsuario) => cambiarUsuario(usuario.id, datos),
    onSuccess: async (_usuario, datos) => {
      setPanel(null);
      setAviso(
        datos.activo === false
          ? 'Desactivada. Sus sesiones abiertas se cerraron.'
          : datos.activo === true
            ? 'Reactivada. Ya puede volver a entrar.'
            : null,
      );
      await refrescarEquipo(consultas);
    },
  });

  const abrir = (siguiente: Panel) => {
    setAviso(null);
    cambio.reset();
    setPanel(siguiente);
  };

  // Mientras se guarda un cambio de rol, se muestra ya el elegido
  const rolVisible = (cambio.isPending && cambio.variables.rol) || usuario.rol;

  return (
    <li
      aria-labelledby={idNombre}
      className={`space-y-3 rounded-lg border border-stone-200 bg-white p-4 ${
        usuario.activo ? '' : 'opacity-75'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p id={idNombre} className="truncate font-medium">
            {usuario.email}
          </p>
          <p className="flex flex-wrap gap-2 text-xs">
            {esUsted && (
              <span className="rounded-full bg-stone-800 px-2 py-0.5 text-white">Tú</span>
            )}
            {!usuario.activo && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-800">
                Desactivada
              </span>
            )}
            {esUsted && <span className="text-stone-500">{NOMBRE_DE_ROL[usuario.rol]}</span>}
          </p>
        </div>

        {!esUsted && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={`Rol de ${usuario.email}`}
              value={rolVisible}
              disabled={cambio.isPending}
              onChange={(evento) => {
                setAviso(null);
                cambio.mutate({ rol: evento.target.value as RolAdmin });
              }}
              className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm"
            >
              {ROLES_ADMIN.map((r) => (
                <option key={r} value={r}>
                  {NOMBRE_DE_ROL[r]}
                </option>
              ))}
            </select>
            <button type="button" className={botonSecundario} onClick={() => abrir('contrasena')}>
              Restablecer contraseña
            </button>
            {usuario.activo ? (
              <button
                type="button"
                className={botonSecundario}
                onClick={() => abrir('confirmarDesactivar')}
              >
                Desactivar
              </button>
            ) : (
              // Reactivar no necesita confirmación: no le hace daño a nadie
              <button
                type="button"
                className={botonSecundario}
                disabled={cambio.isPending}
                onClick={() => cambio.mutate({ activo: true })}
              >
                Reactivar
              </button>
            )}
          </div>
        )}
      </div>

      {esUsted && (
        <p className="text-xs text-stone-500">
          Para cambiar tu rol o desactivarte, pídeselo a otro administrador.
        </p>
      )}

      {panel === 'confirmarDesactivar' && (
        <div
          role="group"
          aria-label={`Confirmar desactivar a ${usuario.email}`}
          className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm"
        >
          <p>
            ¿Desactivar a <strong>{usuario.email}</strong>? No podrá entrar y sus sesiones abiertas
            se cerrarán ahora mismo. Podrás reactivar la cuenta después.
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" className={botonSecundario} onClick={() => setPanel(null)}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={cambio.isPending}
              onClick={() => cambio.mutate({ activo: false })}
              className="rounded-md bg-rose-700 px-3 py-1 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-60"
            >
              Sí, desactivar
            </button>
          </div>
        </div>
      )}

      {panel === 'contrasena' && (
        <FormularioRestablecer
          usuario={usuario}
          alCerrar={() => setPanel(null)}
          alTerminar={() => {
            setPanel(null);
            setAviso('Contraseña restablecida. Sus sesiones abiertas se cerraron.');
          }}
        />
      )}

      {cambio.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {mensajeDeAccion(cambio.error)}
        </p>
      )}
      {aviso && (
        <p role="status" className="text-sm text-emerald-800">
          {aviso}
        </p>
      )}
    </li>
  );
}

function FormularioRestablecer({
  usuario,
  alCerrar,
  alTerminar,
}: {
  usuario: UsuarioPanel;
  alCerrar: () => void;
  alTerminar: () => void;
}) {
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState<string | undefined>();
  const restablecimiento = useMutation({
    mutationFn: (nueva: string) => restablecerContrasena(usuario.id, nueva),
    onSuccess: alTerminar,
  });

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (restablecimiento.isPending) return;
    const validacion = restablecerContrasenaSchema.safeParse({ contrasena });
    if (!validacion.success) {
      setError(erroresDeZod(validacion.error).contrasena);
      return;
    }
    setError(undefined);
    restablecimiento.mutate(validacion.data.contrasena);
  };

  return (
    <form
      onSubmit={alEnviar}
      noValidate
      aria-label={`Restablecer contraseña de ${usuario.email}`}
      className="space-y-3 rounded-md border border-stone-300 bg-stone-50 p-3"
    >
      <CampoContrasena
        id={`contrasena-${usuario.id}`}
        etiqueta="Nueva contraseña"
        valor={contrasena}
        alCambiar={setContrasena}
        error={error}
        autoFocus
      />
      {restablecimiento.isError && (
        <p role="alert" className="text-sm text-rose-700">
          {mensajeDeAccion(restablecimiento.error)}
        </p>
      )}
      <BotonesFormulario guardando={restablecimiento.isPending} alCancelar={alCerrar} />
    </form>
  );
}
