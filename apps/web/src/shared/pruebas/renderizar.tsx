import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { ProveedorDeCarrito } from '../../features/carrito/ProveedorDeCarrito';
import { crearClienteDeConsultas } from '../api/cliente-de-consultas';
import { ProveedorDeTema } from '../tema/ProveedorDeTema';

/**
 * Dibuja un componente con los MISMOS proveedores que main.tsx (caché de
 * consultas con su política de reintentos real, tema, carrito y enrutador).
 * Un cliente nuevo por prueba: ninguna prueba hereda datos en caché de otra.
 *
 * El enrutador es de MEMORIA: la "barra de direcciones" vive dentro de la
 * prueba (`ruta` es la URL inicial), sin tocar la del navegador de jsdom.
 */
export function renderizarConProveedores(interfaz: ReactElement, { ruta = '/' } = {}) {
  return render(
    <QueryClientProvider client={crearClienteDeConsultas()}>
      <ProveedorDeTema>
        <ProveedorDeCarrito>
          <MemoryRouter initialEntries={[ruta]}>{interfaz}</MemoryRouter>
        </ProveedorDeCarrito>
      </ProveedorDeTema>
    </QueryClientProvider>,
  );
}
