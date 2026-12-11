/**
 * Pruebas de COMPONENTES del carrito: la tienda completa, usada como la usaría
 * una persona (botones y textos visibles), contra la API simulada.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { menuDePrueba, perfilDePrueba, simularApi } from '../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../shared/pruebas/renderizar';
import { Tienda } from '../storefront/Tienda';
import { CLAVE_CARRITO } from './carrito';

const platos = menuDePrueba.categorias.flatMap((c) => c.platos);
const AREPA = platos.find((p) => p.nombre === 'Arepa con queso')!; // $8.000
const CHORIZO = platos.find((p) => p.nombre === 'Chorizo picante')!; // agotado

/** Intl usa espacios especiales en los precios: se normalizan para comparar. */
const normalizar = (texto: string | null) => (texto ?? '').replace(/\s/g, ' ');

async function abrirTienda() {
  const usuario = userEvent.setup();
  const vista = renderizarConProveedores(<Tienda />);
  // El menú cargó (el botón de la arepa puede ser "Agregar" o "− 1 +")
  await screen.findByText('Arepa con queso');
  return { usuario, vista };
}

const barra = () => screen.queryByRole('button', { name: /Ver mi pedido/ });

describe('Carrito', () => {
  it('agregar un plato muestra la barra con unidades y total', async () => {
    simularApi();
    const { usuario } = await abrirTienda();
    expect(barra()).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }));

    expect(normalizar(barra()!.textContent)).toBe('Ver mi pedido 1$ 8.000');
  });

  it('un plato agotado no se puede agregar', async () => {
    simularApi();
    await abrirTienda();

    expect(screen.getByText('Chorizo picante')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Agregar Chorizo picante al pedido' }),
    ).not.toBeInTheDocument();
  });

  it('+ y − cambian la cantidad; en 0 el plato sale del pedido', async () => {
    simularApi();
    const { usuario } = await abrirTienda();
    await usuario.click(screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }));

    await usuario.click(screen.getByRole('button', { name: 'Agregar uno más de Arepa con queso' }));
    await usuario.click(screen.getByRole('button', { name: 'Agregar uno más de Arepa con queso' }));
    expect(normalizar(barra()!.textContent)).toBe('Ver mi pedido 3$ 24.000');

    for (let i = 0; i < 3; i++) {
      await usuario.click(screen.getByRole('button', { name: 'Quitar uno de Arepa con queso' }));
    }
    expect(barra()).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }),
    ).toBeInTheDocument();
  });

  it('el pedido sigue ahí al volver a la página (localStorage)', async () => {
    simularApi();
    const { usuario, vista } = await abrirTienda();
    await usuario.click(screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }));
    vista.unmount(); // "cerrar la pestaña"

    await abrirTienda(); // "volver a entrar"

    expect(await screen.findByRole('button', { name: /Ver mi pedido/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(CLAVE_CARRITO)!)).toEqual([
      { platoId: AREPA.id, cantidad: 1 },
    ]);
  });

  it('el panel muestra el detalle, guarda notas y se cierra con Escape', async () => {
    simularApi();
    const { usuario } = await abrirTienda();
    await usuario.click(screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }));
    await usuario.click(barra()!);

    const panel = screen.getByRole('dialog', { name: 'Tu pedido' });
    expect(normalizar(within(panel).getByText(/c\/u/).textContent)).toBe('$ 8.000 c/u');
    await usuario.type(within(panel).getByLabelText('Nota para Arepa con queso'), 'Sin queso');
    const guardado = JSON.parse(localStorage.getItem(CLAVE_CARRITO)!) as { notas?: string }[];
    expect(guardado[0]?.notas).toBe('Sin queso');

    await usuario.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(barra()).toHaveFocus(); // el foco vuelve a donde estaba
  });

  it('"Quitar" en el panel saca el plato', async () => {
    simularApi();
    const { usuario } = await abrirTienda();
    await usuario.click(screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }));
    await usuario.click(barra()!);

    await usuario.click(screen.getByRole('button', { name: 'Quitar Arepa con queso del pedido' }));

    expect(within(screen.getByRole('dialog')).getByText('Tu pedido está vacío.')).toBeVisible();
  });

  it('avisa que el restaurante está cerrado (se puede armar, no enviar)', async () => {
    simularApi({ perfil: { estado: 200, cuerpo: { ...perfilDePrueba, abiertoAhora: false } } });
    const { usuario } = await abrirTienda();
    await usuario.click(screen.getByRole('button', { name: 'Agregar Arepa con queso al pedido' }));
    await usuario.click(barra()!);

    expect(within(screen.getByRole('dialog')).getByText(/Estamos cerrados/)).toBeVisible();
  });

  it('un plato guardado que se agotó desde la última visita queda marcado y no suma', async () => {
    localStorage.setItem(
      CLAVE_CARRITO,
      JSON.stringify([
        { platoId: AREPA.id, cantidad: 1 },
        { platoId: CHORIZO.id, cantidad: 2 },
      ]),
    );
    simularApi();
    const { usuario } = await abrirTienda();

    // La barra cuenta solo lo que se puede pedir
    expect(normalizar(barra()!.textContent)).toBe('Ver mi pedido 1$ 8.000');
    await usuario.click(barra()!);
    expect(
      within(screen.getByRole('dialog')).getByText('No disponible: quítalo para continuar'),
    ).toBeVisible();
  });
});
