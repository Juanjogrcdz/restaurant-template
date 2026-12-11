/**
 * Pruebas de la página de ESTADO (/pedido/:codigo) y del buscador de la tienda.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import { pedidoPublicoDePrueba, simularApi } from '../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../shared/pruebas/renderizar';
import { esEnlaceDeWhatsapp } from './api-pedidos';

const normalizar = (texto: string | null) => (texto ?? '').replace(/\s/g, ' ');

describe('Página del pedido', () => {
  it('muestra estado, pasos, detalle y la hora en la zona del restaurante', async () => {
    simularApi();
    renderizarConProveedores(<App />, { ruta: '/pedido/PED-7K3QX' });

    expect(
      await screen.findByRole('heading', { name: 'Estado: En preparación' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Estamos preparando tu pedido.');
    expect(screen.getByText('En preparación', { selector: 'li' })).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(normalizar(screen.getByText(/2 × Arepa con queso/).closest('li')!.textContent)).toBe(
      '2 × Arepa con queso$ 16.000',
    );
    expect(normalizar(screen.getByText('Total').parentElement!.textContent)).toBe('Total$ 22.500');
    expect(screen.getByText('A domicilio')).toBeInTheDocument();
    // 17:05 UTC = 12:05 p. m. en Bogotá
    expect(normalizar(screen.getByText(/2026/).textContent)).toMatch(/12:05/);
  });

  it('sin venir de "Confirmar pedido" no muestra el botón de WhatsApp', async () => {
    simularApi();
    renderizarConProveedores(<App />, { ruta: '/pedido/PED-7K3QX' });

    await screen.findByRole('heading', { name: /Estado:/ });
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });

  it('acepta el código en minúsculas y consulta la versión normalizada', async () => {
    const { rutasPedidas } = simularApi();
    renderizarConProveedores(<App />, { ruta: '/pedido/ped-7k3qx' });

    await screen.findByRole('heading', { name: /Estado:/ });
    expect(rutasPedidas()).toContain('/api/v1/pedidos/PED-7K3QX');
  });

  it('un pedido cancelado se ve como cancelado y sin la barra de pasos', async () => {
    simularApi({
      pedido: { estado: 200, cuerpo: { ...pedidoPublicoDePrueba, estado: 'CANCELADO' } },
    });
    renderizarConProveedores(<App />, { ruta: '/pedido/PED-7K3QX' });

    expect(await screen.findByRole('heading', { name: 'Estado: Cancelado' })).toBeInTheDocument();
    expect(document.querySelector('[aria-current="step"]')).toBeNull();
    expect(screen.queryByText('En preparación')).not.toBeInTheDocument();
  });

  it('código inexistente (404): lo dice claramente', async () => {
    simularApi({
      pedido: {
        estado: 404,
        cuerpo: { error: { codigo: 'PEDIDO_NO_ENCONTRADO', mensaje: 'No existe' } },
      },
    });
    renderizarConProveedores(<App />, { ruta: '/pedido/PED-ZZZZZ' });

    expect(
      await screen.findByRole('heading', { name: 'No encontramos ese pedido' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('PED-ZZZZZ');
  });

  it('código con formato inválido: ni siquiera consulta a la API', async () => {
    const { rutasPedidas } = simularApi();
    renderizarConProveedores(<App />, { ruta: '/pedido/hola' });

    expect(await screen.findByRole('heading', { name: 'Código no válido' })).toBeInTheDocument();
    expect(rutasPedidas().some((ruta) => ruta.startsWith('/api/v1/pedidos'))).toBe(false);
  });
});

describe('Buscar pedido desde la tienda', () => {
  it('con un código válido (aunque sea en minúsculas) lleva a su página', async () => {
    simularApi();
    const usuario = userEvent.setup();
    renderizarConProveedores(<App />);

    await usuario.type(await screen.findByLabelText('Código del pedido'), ' ped-7k3qx ');
    await usuario.click(screen.getByRole('button', { name: 'Consultar estado' }));

    expect(await screen.findByRole('heading', { name: /Estado:/ })).toBeInTheDocument();
  });

  it('con un código mal escrito avisa y no navega', async () => {
    simularApi();
    const usuario = userEvent.setup();
    renderizarConProveedores(<App />);

    const campo = await screen.findByLabelText('Código del pedido');
    await usuario.type(campo, 'PED-0000');
    await usuario.click(screen.getByRole('button', { name: 'Consultar estado' }));

    expect(campo).toHaveAccessibleDescription(/por ejemplo PED-7K3QX/);
    expect(screen.getByRole('heading', { name: 'Nuestro menú' })).toBeInTheDocument();
  });
});

describe('Rutas', () => {
  it('una URL desconocida muestra "Esta página no existe" con enlace al menú', () => {
    simularApi();
    renderizarConProveedores(<App />, { ruta: '/no-existe' });

    expect(screen.getByRole('heading', { name: 'Esta página no existe' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver el menú' })).toHaveAttribute('href', '/');
  });
});

describe('esEnlaceDeWhatsapp', () => {
  it.each([
    ['https://wa.me/573001112233?text=hola', true],
    ['http://wa.me/573001112233', false], // sin cifrar
    ['https://wa.me.evil.com/573001112233', false],
    ['https://evil.com/?https://wa.me/', false],
    ['javascript:alert(1)', false],
    ['no es una url', false],
  ])('%s → %s', (url, esperado) => {
    expect(esEnlaceDeWhatsapp(url)).toBe(esperado);
  });
});
