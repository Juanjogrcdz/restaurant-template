/**
 * Comparte el carrito con toda la página (tarjetas del menú, barra, panel)
 * sin pasarlo de componente en componente. Cada cambio se guarda en
 * localStorage.
 */
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import {
  agregarPlato,
  cambiarCantidad,
  cambiarNotas,
  type Carrito,
  guardarCarrito,
  leerCarrito,
  quitarPlato,
} from './carrito';

interface ValorCarrito {
  lineas: Carrito;
  agregar: (platoId: string) => void;
  cambiarCantidad: (platoId: string, cantidad: number) => void;
  cambiarNotas: (platoId: string, notas: string) => void;
  quitar: (platoId: string) => void;
  vaciar: () => void;
}

const ContextoCarrito = createContext<ValorCarrito | null>(null);

export function ProveedorDeCarrito({ children }: { children: ReactNode }) {
  // La función inicial corre UNA vez: lee lo guardado en la visita anterior
  const [lineas, setLineas] = useState<Carrito>(() => leerCarrito());

  useEffect(() => {
    guardarCarrito(lineas);
  }, [lineas]);

  const valor = useMemo<ValorCarrito>(
    () => ({
      lineas,
      agregar: (platoId) => setLineas((actual) => agregarPlato(actual, platoId)),
      cambiarCantidad: (platoId, cantidad) =>
        setLineas((actual) => cambiarCantidad(actual, platoId, cantidad)),
      cambiarNotas: (platoId, notas) => setLineas((actual) => cambiarNotas(actual, platoId, notas)),
      quitar: (platoId) => setLineas((actual) => quitarPlato(actual, platoId)),
      vaciar: () => setLineas([]),
    }),
    [lineas],
  );

  return <ContextoCarrito.Provider value={valor}>{children}</ContextoCarrito.Provider>;
}

export function useCarrito(): ValorCarrito {
  const valor = useContext(ContextoCarrito);
  if (!valor) throw new Error('useCarrito debe usarse dentro de <ProveedorDeCarrito>');
  return valor;
}
