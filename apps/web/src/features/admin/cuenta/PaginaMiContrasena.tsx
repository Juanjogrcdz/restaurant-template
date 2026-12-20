/**
 * /admin/mi-contrasena — cada persona (ADMIN u OPERADOR) cambia SU contraseña
 * (slice #13). Pide la actual: quien encuentre el panel abierto en el
 * computador del restaurante no puede adueñarse de la cuenta.
 *
 * Al guardar, la API cierra la sesión en los OTROS dispositivos y este sigue
 * dentro con un pase nuevo.
 */
import { cambioContrasenaPropiaSchema, LARGO_MINIMO_CONTRASENA } from '@restaurante/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { CLAVE_SESION, cambiarMiContrasena, consultaSesion } from '../../../shared/api/sesion';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';
import { CampoContrasena } from '../equipo/CampoContrasena';
import {
  type ErroresPorCampo,
  erroresDeZod,
  erroresDelServidor,
  mensajeDeAccion,
} from '../errores-de-formulario';

const esCodigo = (error: unknown, codigo: string) =>
  error instanceof ErrorDeApi && error.codigo === codigo;

export function PaginaMiContrasena() {
  const consultas = useQueryClient();
  const { data: sesion } = useQuery(consultaSesion);
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [errores, setErrores] = useState<ErroresPorCampo>({});

  const cambio = useMutation({
    mutationFn: cambiarMiContrasena,
    onSuccess: (sesionNueva) => {
      consultas.setQueryData(CLAVE_SESION, sesionNueva);
      setActual('');
      setNueva('');
    },
    onError: (error) => {
      if (esCodigo(error, 'CONTRASENA_ACTUAL_INCORRECTA')) {
        setActual('');
        setErrores({ actual: error.message });
      } else if (esCodigo(error, 'CONTRASENA_CAMBIADA')) {
        // La contraseña cambió desde otro dispositivo: este pase ya no vale.
        // Preguntar de nuevo "¿quién soy?" lleva al ingreso.
        void consultas.invalidateQueries({ queryKey: CLAVE_SESION });
      } else {
        setErrores(erroresDelServidor(error));
      }
    },
  });

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (cambio.isPending) return;
    const validacion = cambioContrasenaPropiaSchema.safeParse({ actual, nueva });
    if (!validacion.success) {
      setErrores(erroresDeZod(validacion.error));
      return;
    }
    setErrores({});
    cambio.mutate(validacion.data);
  };

  const mostrarErrorGeneral =
    cambio.isError && !esCodigo(cambio.error, 'CONTRASENA_ACTUAL_INCORRECTA');

  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-bold">Cambiar mi contraseña</h1>
      <p className="text-sm text-stone-600">
        Al cambiarla se cierra tu sesión en tus otros dispositivos. En este sigues dentro.
      </p>

      <form onSubmit={alEnviar} noValidate className="space-y-4" aria-label="Cambiar mi contraseña">
        {/* El email (oculto) le dice al gestor de contraseñas del navegador
            de QUÉ cuenta es la contraseña nueva, para que actualice la correcta */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={sesion?.email ?? ''}
          readOnly
          hidden
        />
        <Campo id="actual" etiqueta="Contraseña actual" error={errores.actual}>
          <input
            id="actual"
            type="password"
            value={actual}
            onChange={(evento) => setActual(evento.target.value)}
            autoComplete="current-password"
            maxLength={200}
            autoFocus
            {...atributosDeError('actual', errores.actual)}
            className={claseDeCampo(errores.actual)}
          />
        </Campo>
        <CampoContrasena
          id="nueva"
          etiqueta="Contraseña nueva"
          valor={nueva}
          alCambiar={setNueva}
          error={errores.nueva}
          ayuda={`Mínimo ${LARGO_MINIMO_CONTRASENA} caracteres. Una frase es más fácil de recordar: «pollo asado con papas».`}
        />

        {mostrarErrorGeneral && (
          <p role="alert" className="text-sm text-rose-700">
            {mensajeDeAccion(cambio.error)}
          </p>
        )}
        <p role="status" className="text-sm text-emerald-800">
          {cambio.isSuccess && 'Listo: tu contraseña cambió y cerramos tus otras sesiones.'}
        </p>

        <button
          type="submit"
          disabled={cambio.isPending}
          className="rounded-md bg-primario px-4 py-2 text-sm font-medium text-sobre-primario hover:opacity-90 disabled:opacity-60"
        >
          {cambio.isPending ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </section>
  );
}
