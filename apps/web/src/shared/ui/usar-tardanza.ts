import { useEffect, useState } from 'react';

/** Devuelve `true` cuando `activo` lleva más de `milisegundos` seguidos encendido. */
export function useTardanza(activo: boolean, milisegundos: number): boolean {
  const [tarda, setTarda] = useState(false);

  useEffect(() => {
    if (!activo) return;
    const temporizador = setTimeout(() => setTarda(true), milisegundos);
    return () => {
      clearTimeout(temporizador);
      setTarda(false);
    };
  }, [activo, milisegundos]);

  return activo && tarda;
}
