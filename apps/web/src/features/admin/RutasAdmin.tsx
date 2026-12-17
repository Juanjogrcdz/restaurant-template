/**
 * Todas las páginas del panel (/admin/...). Se cargan en un archivo aparte
 * (carga diferida desde App.tsx): los clientes de la tienda, que son casi
 * todas las visitas, no descargan el código del panel.
 */
import { Navigate, Route, Routes } from 'react-router';
import { PaginaNoEncontrada } from '../../shared/ui/PaginaNoEncontrada';
import { PaginaCatalogoAdmin } from './catalogo/PaginaCatalogoAdmin';
import { PaginaEquipo } from './equipo/PaginaEquipo';
import { PaginaPedidos } from './pedidos/PaginaPedidos';
import { PaginaPerfilAdmin } from './perfil/PaginaPerfilAdmin';
import { LayoutPanel } from './sesion/LayoutPanel';
import { PaginaIngreso } from './sesion/PaginaIngreso';
import { RutaProtegida, SoloRoles } from './sesion/RutaProtegida';

export default function RutasAdmin() {
  return (
    <Routes>
      <Route path="ingresar" element={<PaginaIngreso />} />
      <Route
        element={
          <RutaProtegida>
            <LayoutPanel />
          </RutaProtegida>
        }
      >
        <Route index element={<Navigate to="catalogo" replace />} />
        <Route path="pedidos" element={<PaginaPedidos />} />
        <Route path="catalogo" element={<PaginaCatalogoAdmin />} />
        <Route
          path="perfil"
          element={
            <SoloRoles roles={['ADMIN']}>
              <PaginaPerfilAdmin />
            </SoloRoles>
          }
        />
        <Route
          path="equipo"
          element={
            <SoloRoles roles={['ADMIN']}>
              <PaginaEquipo />
            </SoloRoles>
          }
        />
        <Route path="*" element={<PaginaNoEncontrada />} />
      </Route>
    </Routes>
  );
}
