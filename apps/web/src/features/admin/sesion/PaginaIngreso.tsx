/**
 * Página de ingreso al panel: /admin/ingresar
 *
 * Los mensajes son DELIBERADAMENTE vagos ("email o contraseña incorrectos"):
 * la API no dice cuál de los dos falló, para no ayudar a quien adivina.
 */
import { inicioSesionSchema } from '@restaurante/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { ErrorDeApi } from '../../../shared/api/cliente';
import { CLAVE_SESION, consultaSesion, iniciarSesion } from '../../../shared/api/sesion';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';
import { mensajeAmigable } from '../../../shared/ui/mensaje-de-error';
import { type ErroresPorCampo, erroresDeZod } from '../errores-de-formulario';
import { destinoSeguro } from './destino-seguro';

function mensajeDeIngreso(error: unknown): string {
  if (error instanceof ErrorDeApi) {
    if (error.codigo === 'CREDENCIALES_INVALIDAS') return error.message;
    // El límite de intentos: la API ya dice cuántos segundos esperar
    if (error.codigo === 'DEMASIADAS_SOLICITUDES') return error.message;
    // Solo llega con la contraseña correcta: a esa persona sí se le explica
    if (error.codigo === 'CUENTA_DESACTIVADA') return error.message;
  }
  return mensajeAmigable(error);
}

export function PaginaIngreso() {
  const consultas = useQueryClient();
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const destino = destinoSeguro(parametros.get('volver'));
  const sesion = useQuery(consultaSesion);

  const [email, setEmail] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [errores, setErrores] = useState<ErroresPorCampo>({});

  const ingreso = useMutation({
    mutationFn: iniciarSesion,
    onSuccess: (datos) => {
      // Datos de otro usuario (si alguien usó este navegador antes) fuera
      consultas.removeQueries({ queryKey: ['admin'] });
      consultas.setQueryData(CLAVE_SESION, datos);
      void navegar(destino, { replace: true });
    },
    // La contraseña escrita no se conserva tras un intento fallido
    onError: () => setContrasena(''),
  });

  // Ya tiene sesión: directo al panel
  if (sesion.data) return <Navigate to={destino} replace />;

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (ingreso.isPending) return;
    const validacion = inicioSesionSchema.safeParse({ email, contrasena });
    if (!validacion.success) {
      setErrores(erroresDeZod(validacion.error));
      return;
    }
    setErrores({});
    ingreso.mutate(validacion.data);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12">
      {/* El panel no debe aparecer en buscadores */}
      <meta name="robots" content="noindex" />
      <h1 className="text-2xl font-bold">Panel del restaurante</h1>
      <p className="mt-1 text-stone-600">Ingresa con tu cuenta para administrar el menú.</p>

      <form onSubmit={alEnviar} noValidate className="mt-8 space-y-4">
        <Campo id="ingreso-email" etiqueta="Email" error={errores.email}>
          <input
            id="ingreso-email"
            type="email"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            autoComplete="username"
            autoFocus
            maxLength={150}
            {...atributosDeError('ingreso-email', errores.email)}
            className={claseDeCampo(errores.email)}
          />
        </Campo>
        <Campo id="ingreso-contrasena" etiqueta="Contraseña" error={errores.contrasena}>
          <input
            id="ingreso-contrasena"
            type="password"
            value={contrasena}
            onChange={(evento) => setContrasena(evento.target.value)}
            autoComplete="current-password"
            maxLength={200}
            {...atributosDeError('ingreso-contrasena', errores.contrasena)}
            className={claseDeCampo(errores.contrasena)}
          />
        </Campo>

        {ingreso.isError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {mensajeDeIngreso(ingreso.error)}
          </p>
        )}

        <button
          type="submit"
          disabled={ingreso.isPending}
          className="w-full rounded-lg bg-primario px-4 py-2.5 font-medium text-sobre-primario hover:opacity-90 disabled:opacity-60"
        >
          {ingreso.isPending ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  );
}
