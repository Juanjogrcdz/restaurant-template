import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ProveedorDeCarrito } from '../../features/carrito/ProveedorDeCarrito';
import { crearClienteDeConsultas } from '../api/cliente-de-consultas';
import { ProveedorDeTema } from '../tema/ProveedorDeTema';

/**
 * Dibuja un componente con los MISMOS proveedores que main.tsx (caché de
 * consultas con su política de reintentos real, tema y carrito). Un cliente nuevo por
 * prueba: ninguna prueba hereda datos en caché de otra.
 */
export function renderizarConProveedores(interfaz: ReactElement) {
  return render(
    <QueryClientProvider client={crearClienteDeConsultas()}>
      <ProveedorDeTema>
        <ProveedorDeCarrito>{interfaz}</ProveedorDeCarrito>
      </ProveedorDeTema>
    </QueryClientProvider>,
  );
}
