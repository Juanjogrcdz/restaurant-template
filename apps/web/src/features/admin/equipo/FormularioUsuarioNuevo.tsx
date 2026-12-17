/** Agregar a alguien al equipo (slice #12, solo ADMIN). */
import { ROLES_ADMIN, type RolAdmin, usuarioNuevoSchema } from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';
import { BotonesFormulario } from '../catalogo/BotonesFormulario';
import {
  type ErroresPorCampo,
  erroresDelServidor,
  erroresDeZod,
  mensajeDeAccion,
} from '../errores-de-formulario';
import { crearUsuario, NOMBRE_DE_ROL, refrescarEquipo } from './api-equipo';
import { CampoContrasena } from './CampoContrasena';

/** Errores del servidor: el email repetido se muestra junto al campo email. */
function erroresAlCrear(error: unknown): ErroresPorCampo {
  if (error instanceof ErrorDeApi && error.codigo === 'EMAIL_EN_USO') {
    return { email: error.message };
  }
  return erroresDelServidor(error);
}

export function FormularioUsuarioNuevo({ alCerrar }: { alCerrar: () => void }) {
  const consultas = useQueryClient();
  const [email, setEmail] = useState('');
  const [rol, setRol] = useState<RolAdmin>('OPERADOR');
  const [contrasena, setContrasena] = useState('');
  const [errores, setErrores] = useState<ErroresPorCampo>({});

  const creacion = useMutation({
    mutationFn: crearUsuario,
    onSuccess: async () => {
      await refrescarEquipo(consultas);
      alCerrar();
    },
    onError: (error) => setErrores(erroresAlCrear(error)),
  });

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (creacion.isPending) return;
    const validacion = usuarioNuevoSchema.safeParse({ email, rol, contrasena });
    if (!validacion.success) {
      setErrores(erroresDeZod(validacion.error));
      return;
    }
    setErrores({});
    creacion.mutate(validacion.data);
  };

  // Si el error ya se muestra junto a un campo, no se repite abajo
  const errorGeneral = creacion.isError && Object.keys(erroresAlCrear(creacion.error)).length === 0;

  return (
    <form
      onSubmit={alEnviar}
      noValidate
      aria-label="Agregar persona"
      className="space-y-3 rounded-lg border border-stone-300 bg-stone-50 p-4"
    >
      <Campo id="nuevo-email" etiqueta="Email" error={errores.email}>
        <input
          id="nuevo-email"
          type="email"
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          autoComplete="off"
          maxLength={150}
          autoFocus
          {...atributosDeError('nuevo-email', errores.email)}
          className={claseDeCampo(errores.email)}
        />
      </Campo>
      <Campo id="nuevo-rol" etiqueta="Rol" error={errores.rol}>
        <select
          id="nuevo-rol"
          value={rol}
          onChange={(evento) => setRol(evento.target.value as RolAdmin)}
          className={claseDeCampo(errores.rol)}
        >
          {ROLES_ADMIN.map((r) => (
            <option key={r} value={r}>
              {NOMBRE_DE_ROL[r]}
            </option>
          ))}
        </select>
      </Campo>
      <CampoContrasena
        id="nuevo-contrasena"
        etiqueta="Contraseña inicial"
        valor={contrasena}
        alCambiar={setContrasena}
        error={errores.contrasena}
      />
      {errorGeneral && (
        <p role="alert" className="text-sm text-rose-700">
          {mensajeDeAccion(creacion.error)}
        </p>
      )}
      <BotonesFormulario guardando={creacion.isPending} alCancelar={alCerrar} />
    </form>
  );
}
