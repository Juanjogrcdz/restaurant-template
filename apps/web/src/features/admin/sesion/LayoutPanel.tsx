/**
 * Marco común de las pantallas del panel: encabezado con navegación, quién
 * está conectado, cuándo vence su sesión y los botones para salir:
 *   - "Cerrar sesión": solo este dispositivo (el computador del restaurante
 *     lo comparten varias personas).
 *   - "Cerrar en todos los dispositivos": invalida todos los pases, incluida
 *     una copia que alguien se haya llevado.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { consultaPerfilRestaurante } from '../../../shared/api/consultas';
import {
  CLAVE_SESION,
  cerrarSesion,
  cerrarSesionEnTodos,
  consultaSesion,
  esSesionPerdida,
} from '../../../shared/api/sesion';
import { INICIO_PANEL } from './destino-seguro';
import { describirVencimiento, msHastaVencer } from './vencimiento';

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium ${
    isActive ? 'bg-acento text-sobre-acento' : 'text-stone-700 hover:bg-stone-200'
  }`;

export function LayoutPanel() {
  const consultas = useQueryClient();
  const navegar = useNavigate();
  const { data: sesion } = useQuery(consultaSesion);
  const { data: perfil } = useQuery(consultaPerfilRestaurante);

  // Al llegar la hora de vencimiento, se vuelve a preguntar "¿quién soy?":
  // la API responde 401 y RutaProtegida lleva a la página de ingreso. Así no
  // se descubre la sesión vencida recién al intentar guardar un formulario.
  const venceEn = sesion?.venceEn;
  useEffect(() => {
    if (!venceEn) return;
    const temporizador = setTimeout(
      () => void consultas.invalidateQueries({ queryKey: CLAVE_SESION }),
      msHastaVencer(venceEn),
    );
    return () => clearTimeout(temporizador);
  }, [venceEn, consultas]);

  const olvidarSesionYSalir = () => {
    consultas.removeQueries({ queryKey: ['admin'] });
    consultas.setQueryData(CLAVE_SESION, null);
    void navegar('/admin/ingresar', { replace: true });
  };

  const salida = useMutation({
    mutationFn: cerrarSesion,
    // Aunque la API no responda, en ESTE navegador se olvida todo
    onSettled: olvidarSesionYSalir,
  });

  const salidaEnTodos = useMutation({
    mutationFn: cerrarSesionEnTodos,
    onSuccess: olvidarSesionYSalir,
    // Si la API no confirmó, los otros dispositivos SIGUEN abiertos: no se
    // finge éxito. Solo si el pase ya no valía (SIN_SESION) no hay nada que cerrar.
    onError: (error) => {
      if (esSesionPerdida(error)) olvidarSesionYSalir();
    },
  });
  const saliendo = salida.isPending || salidaEnTodos.isPending;

  if (!sesion) return null; // RutaProtegida ya lo garantiza

  return (
    <div className="min-h-screen">
      <meta name="robots" content="noindex" />
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <Link to={INICIO_PANEL} className="font-bold">
            {perfil?.nombreComercial ?? 'Panel'}
          </Link>
          <nav aria-label="Secciones del panel" className="flex flex-wrap gap-1">
            <NavLink to="/admin/pedidos" className={claseEnlace}>
              Pedidos
            </NavLink>
            <NavLink to="/admin/catalogo" className={claseEnlace}>
              Catálogo
            </NavLink>
            {sesion.rol === 'ADMIN' && (
              <>
                <NavLink to="/admin/perfil" className={claseEnlace}>
                  Perfil del restaurante
                </NavLink>
                <NavLink to="/admin/equipo" className={claseEnlace}>
                  Equipo
                </NavLink>
              </>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <div className="text-right leading-tight">
              <p className="font-medium">{sesion.email}</p>
              <p className="text-xs text-stone-500">
                {sesion.rol === 'ADMIN' ? 'Administrador' : 'Operador'}
                {perfil && ` · ${describirVencimiento(sesion.venceEn, perfil)}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => salida.mutate()}
              disabled={saliendo}
              className="rounded-md border border-stone-300 px-3 py-1.5 hover:bg-stone-100 disabled:opacity-60"
            >
              Cerrar sesión
            </button>
          </div>
          <div className="flex w-full flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs">
            {salidaEnTodos.isError && !esSesionPerdida(salidaEnTodos.error) && (
              <p role="alert" className="text-red-700">
                No se pudo cerrar en los demás dispositivos. Intenta de nuevo.
              </p>
            )}
            <Link
              to="/admin/mi-contrasena"
              className="text-stone-600 underline underline-offset-2 hover:text-stone-900"
            >
              Cambiar mi contraseña
            </Link>
            <button
              type="button"
              onClick={() => salidaEnTodos.mutate()}
              disabled={saliendo}
              className="text-stone-600 underline underline-offset-2 hover:text-stone-900 disabled:opacity-60"
            >
              Cerrar sesión en todos los dispositivos
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
