import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { consultaPerfilRestaurante } from '../api/consultas';
import { aplicarTema, guardarTema, temaDesdePerfil } from './tema';

/**
 * Pide el perfil del restaurante y, cuando llega, aplica sus colores y los
 * guarda para la próxima visita. El tema de la caché ya se aplicó en main.tsx,
 * antes del primer render; aquí solo se actualiza si el dueño cambió algo.
 */
export function ProveedorDeTema({ children }: { children: ReactNode }) {
  const { data: perfil } = useQuery(consultaPerfilRestaurante);

  useEffect(() => {
    if (!perfil) return;
    const tema = temaDesdePerfil(perfil);
    aplicarTema(tema);
    guardarTema(tema);
  }, [perfil]);

  return children;
}
