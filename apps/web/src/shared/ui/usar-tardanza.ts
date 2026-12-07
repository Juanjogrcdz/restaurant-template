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

  // `activo &&` NO sobra. Cuando `activo` pasa a false, React dibuja ANTES de
  // correr la limpieza del efecto: en ese render `tarda` aún vale true. Sin esta
  // condición el aviso parpadearía un instante justo al terminar la carga.
  // La prueba "no parpadea" (usar-tardanza.test.ts) protege esta línea.
  return activo && tarda;
}
