import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { ProveedorDeCarrito } from './features/carrito/ProveedorDeCarrito';
import { crearClienteDeConsultas } from './shared/api/cliente-de-consultas';
import { ProveedorDeTema } from './shared/tema/ProveedorDeTema';
import { aplicarTemaGuardado } from './shared/tema/tema';
import './index.css';

// ANTES de que React dibuje nada: colores de la visita anterior (sin parpadeo)
aplicarTemaGuardado();

const contenedor = document.getElementById('root');
if (!contenedor) {
  throw new Error('No se encontró el elemento #root en index.html');
}

createRoot(contenedor).render(
  <StrictMode>
    <QueryClientProvider client={crearClienteDeConsultas()}>
      <ProveedorDeTema>
        <ProveedorDeCarrito>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ProveedorDeCarrito>
      </ProveedorDeTema>
    </QueryClientProvider>
  </StrictMode>,
);
