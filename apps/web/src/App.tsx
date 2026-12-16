import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { PaginaPedido } from './features/pedido/PaginaPedido';
import { Tienda } from './features/storefront/Tienda';
import { Esqueleto } from './shared/ui/Esqueleto';
import { PaginaNoEncontrada } from './shared/ui/PaginaNoEncontrada';

// El panel se descarga SOLO al entrar a /admin (archivo JS aparte)
const RutasAdmin = lazy(() => import('./features/admin/RutasAdmin'));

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
      <Route
        path="/admin/*"
        element={
          <Suspense
            fallback={
              <div className="mx-auto max-w-4xl px-4 py-10" aria-busy="true">
                <span className="sr-only">Cargando el panel…</span>
                <Esqueleto className="h-40" />
              </div>
            }
          >
            <RutasAdmin />
          </Suspense>
        }
      />
      <Route path="*" element={<PaginaNoEncontrada />} />
    </Routes>
  );
}
