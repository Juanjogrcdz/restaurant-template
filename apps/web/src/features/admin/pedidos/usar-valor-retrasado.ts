import { useEffect, useState } from 'react';

/**
 * Devuelve `valor` solo cuando lleva `milisegundos` sin cambiar. Para el
 * buscador: "maría" no dispara 5 peticiones (m, ma, mar...), sino una al
 * dejar de escribir. Como el ascensor que espera a que entre el último.
 */
export function useValorRetrasado<T>(valor: T, milisegundos: number): T {
  const [retrasado, setRetrasado] = useState(valor);
  useEffect(() => {
    const temporizador = setTimeout(() => setRetrasado(valor), milisegundos);
    return () => clearTimeout(temporizador);
  }, [valor, milisegundos]);
  return retrasado;
}
