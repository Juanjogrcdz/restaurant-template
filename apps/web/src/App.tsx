import { Route, Routes } from 'react-router';
import { PaginaPedido } from './features/pedido/PaginaPedido';
import { Tienda } from './features/storefront/Tienda';
import { PaginaNoEncontrada } from './shared/ui/PaginaNoEncontrada';

/**
 * Mapa de páginas. Como el índice de un libro: la URL dice en qué página
 * estamos y React Router muestra el componente que le corresponde, sin
 * recargar el sitio. nginx devuelve index.html para cualquier ruta, así que
 * abrir /pedido/PED-7K3QX directamente (o recargar) también funciona.
 */
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Tienda />} />
      <Route path="/pedido/:codigo" element={<PaginaPedido />} />
      <Route path="*" element={<PaginaNoEncontrada />} />
    </Routes>
  );
}
