import { Tienda } from './features/storefront/Tienda';

// Por ahora una sola página. El enrutador llega con el seguimiento de pedidos
// y el panel administrativo (Fases 2 y 3).
export function App() {
  return <Tienda />;
}
