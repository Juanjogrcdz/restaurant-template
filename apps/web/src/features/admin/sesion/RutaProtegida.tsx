/**
 * El "vigilante" de las pantallas del panel, del lado de la web.
 *
 * OJO: esto es COMODIDAD, no seguridad. Esconder una pantalla no protege
 * nada: quien sepa usar la consola puede llamar a la API directamente. La
 * seguridad real está en la API (guardias exigirSesion/exigirRol). Aquí solo
 * se evita mostrarle a alguien un formulario que de todas formas fallaría.
 */
import type { RolAdmin } from '@restaurante/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { consultaSesion } from '../../../shared/api/sesion';
import { Esqueleto } from '../../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../../shared/ui/MensajeDeError';
import { INICIO_PANEL } from './destino-seguro';

export function RutaProtegida({ children }: { children: ReactNode }) {
  const sesion = useQuery(consultaSesion);
  const ubicacion = useLocation();

  if (sesion.isPending) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10" aria-busy="true">
        <span className="sr-only">Cargando el panel…</span>
        <Esqueleto className="h-10 w-48" />
        <Esqueleto className="h-40" />
      </div>
    );
  }
  if (sesion.isError) {
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <MensajeDeError error={sesion.error} alReintentar={() => void sesion.refetch()} />
      </div>
    );
  }
  if (!sesion.data) {
    const volver = new URLSearchParams({ volver: ubicacion.pathname });
    return <Navigate to={`/admin/ingresar?${volver.toString()}`} replace />;
  }
  return children;
}

/** Muestra `children` solo a ciertos roles (para el resto, un aviso). */
export function SoloRoles({ roles, children }: { roles: RolAdmin[]; children: ReactNode }) {
  const { data: sesion } = useQuery(consultaSesion);
  if (sesion && roles.includes(sesion.rol)) return children;
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-bold">No tienes permiso para ver esta sección</h1>
      <p className="mt-2 text-stone-600">Pídele al administrador del restaurante que lo haga.</p>
      <Link to={INICIO_PANEL} className="mt-6 inline-block underline">
        Ir a los pedidos
      </Link>
    </div>
  );
}
