/**
 * Pantalla del equipo: /admin/equipo (solo ADMIN, slice #12).
 * Quién puede entrar al panel, con qué rol, y el botón para "despedir"
 * (desactivar) sin borrar a nadie.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { consultaSesion } from '../../../shared/api/sesion';
import { Esqueleto } from '../../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../../shared/ui/MensajeDeError';
import { consultaEquipo } from './api-equipo';
import { FilaUsuario } from './FilaUsuario';
import { FormularioUsuarioNuevo } from './FormularioUsuarioNuevo';

export function PaginaEquipo() {
  const equipo = useQuery(consultaEquipo);
  const { data: sesion } = useQuery(consultaSesion);
  const [creando, setCreando] = useState(false);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Equipo</h1>
        {!creando && (
          <button
            type="button"
            onClick={() => setCreando(true)}
            className="rounded-md bg-primario px-4 py-2 text-sm font-medium text-sobre-primario hover:opacity-90"
          >
            Agregar persona
          </button>
        )}
      </div>
      <p className="text-sm text-stone-600">
        <strong>Administrador:</strong> todo, incluidos el perfil del restaurante y el equipo.{' '}
        <strong>Operador:</strong> marca platos agotados y atiende los pedidos.
      </p>

      {creando && <FormularioUsuarioNuevo alCerrar={() => setCreando(false)} />}

      {equipo.isPending ? (
        <div className="space-y-3" aria-busy="true">
          <span className="sr-only">Cargando el equipo…</span>
          <Esqueleto className="h-20" />
          <Esqueleto className="h-20" />
        </div>
      ) : equipo.isError ? (
        <MensajeDeError error={equipo.error} alReintentar={() => void equipo.refetch()} />
      ) : (
        <ul aria-label="Personas del equipo" className="space-y-3">
          {equipo.data.map((usuario) => (
            <FilaUsuario
              key={usuario.id}
              usuario={usuario}
              esUsted={usuario.email === sesion?.email}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
