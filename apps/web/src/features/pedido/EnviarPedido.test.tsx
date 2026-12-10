/**
 * Pruebas del flujo de COMPRA: carrito → "Continuar" → datos → "Confirmar
 * pedido" → página del pedido con el botón de WhatsApp. Todo con la aplicación
 * completa (rutas incluidas) y la API simulada.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import {
  menuDePrueba,
  pedidoCreadoDePrueba,
  perfilDePrueba,
  simularApi,
} from '../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../shared/pruebas/renderizar';
import { CLAVE_CARRITO } from '../carrito/carrito';

const platos = menuDePrueba.categorias.flatMap((c) => c.platos);
const AREPA = platos.find((p) => p.nombre === 'Arepa con queso')!; // $8.000

const menuConArepaAgotada = {
  ...menuDePrueba,
  categorias: menuDePrueba.categorias.map((c) => ({
    ...c,
    platos: c.platos.map((p) => (p.id === AREPA.id ? { ...p, disponible: false } : p)),
  })),
};

/** Abre la tienda con 2 arepas en el carrito y el panel abierto. */
async function abrirPanelConArepas() {
  localStorage.setItem(CLAVE_CARRITO, JSON.stringify([{ platoId: AREPA.id, cantidad: 2 }]));
  const usuario = userEvent.setup();
  renderizarConProveedores(<App />);
  await usuario.click(await screen.findByRole('button', { name: /Ver mi pedido/ }));
  return { usuario, panel: screen.getByRole('dialog') };
}

/** Llega al paso de datos y llena lo mínimo para un domicilio válido. */
async function llenarDatos(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByRole('button', { name: 'Continuar' }));
  await usuario.type(screen.getByLabelText('Tu nombre'), '  Ana Pérez ');
  await usuario.type(screen.getByLabelText('Teléfono de contacto'), '300 111 2233');
  await usuario.type(screen.getByLabelText('Dirección de entrega'), 'Calle 10 # 5-20');
}

const confirmar = () => screen.getByRole('button', { name: 'Confirmar pedido' });

describe('Enviar pedido', () => {
  it('con datos válidos envía SOLO qué y cuánto (sin precios) y lleva a la página del pedido', async () => {
    const api = simularApi();
    const { usuario } = await abrirPanelConArepas();
    await usuario.type(screen.getByLabelText('Nota para Arepa con queso'), 'Sin cebolla');
    await llenarDatos(usuario);

    await usuario.click(confirmar());

    // Llegó a /pedido/PED-7K3QX con el botón para WhatsApp
    const enlace = await screen.findByRole('link', { name: 'Enviar pedido por WhatsApp' });
    expect(enlace).toHaveAttribute('href', pedidoCreadoDePrueba.whatsappUrl);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', expect.stringContaining('noopener'));

    // Lo que viajó: normalizado (sin espacios de sobra) y SIN precios ni nombres
    expect(api.pedidosEnviados()).toEqual([
      {
        nombreCliente: 'Ana Pérez',
        telefonoContacto: '300 111 2233',
        tipoEntrega: 'DOMICILIO',
        direccionEntrega: 'Calle 10 # 5-20',
        items: [{ platoId: AREPA.id, cantidad: 2, notas: 'Sin cebolla' }],
      },
    ]);
    expect(JSON.stringify(api.pedidosEnviados())).not.toMatch(/precio|8000|Arepa/);

    // El carrito quedó vacío (también en localStorage)
    expect(localStorage.getItem(CLAVE_CARRITO)).toBeNull();
  });

  it('sin datos muestra los errores, pone el foco en el primero y NO envía nada', async () => {
    const api = simularApi();
    const { usuario } = await abrirPanelConArepas();
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }));

    await usuario.click(confirmar());

    const nombre = screen.getByLabelText('Tu nombre');
    expect(nombre).toHaveAttribute('aria-invalid', 'true');
    expect(nombre).toHaveAccessibleDescription('Escribe tu nombre');
    expect(nombre).toHaveFocus();
    expect(screen.getByLabelText('Teléfono de contacto')).toHaveAccessibleDescription(
      'Escribe tu teléfono',
    );
    expect(screen.getByLabelText('Dirección de entrega')).toHaveAccessibleDescription(
      'La dirección es obligatoria para domicilios',
    );
    expect(api.pedidosEnviados()).toEqual([]);
  });

  it('"Recoger en el local" oculta la dirección y no la envía aunque se hubiera escrito', async () => {
    const api = simularApi();
    const { usuario } = await abrirPanelConArepas();
    await llenarDatos(usuario);

    await usuario.click(screen.getByLabelText('Recoger en el local'));
    expect(screen.queryByLabelText('Dirección de entrega')).not.toBeInTheDocument();
    await usuario.click(confirmar());

    await screen.findByRole('link', { name: 'Enviar pedido por WhatsApp' });
    const [enviado] = api.pedidosEnviados() as { tipoEntrega: string; direccionEntrega?: string }[];
    expect(enviado).toMatchObject({ tipoEntrega: 'RECOGER' });
    expect(enviado).not.toHaveProperty('direccionEntrega');
  });

  it('mientras se envía, el botón se desactiva: dos toques = un solo pedido', async () => {
    const api = simularApi({ crearPedido: 'pendiente' });
    const { usuario } = await abrirPanelConArepas();
    await llenarDatos(usuario);

    await usuario.click(confirmar());
    const boton = screen.getByRole('button', { name: 'Enviando…' });
    expect(boton).toBeDisabled();
    await usuario.click(boton);

    expect(api.pedidosEnviados()).toHaveLength(1);
  });

  it('si un plato se agotó mientras llenaba el formulario, vuelve al carrito y lo marca', async () => {
    const api = simularApi();
    const { usuario, panel } = await abrirPanelConArepas();
    await llenarDatos(usuario);
    api.cambiar({
      menu: { estado: 200, cuerpo: menuConArepaAgotada },
      crearPedido: {
        estado: 409,
        cuerpo: {
          error: {
            codigo: 'PLATO_AGOTADO',
            mensaje: 'Ya no tenemos disponible: Arepa con queso.',
            detalles: { platoIds: [AREPA.id] },
          },
        },
      },
    });

    await usuario.click(confirmar());

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Ya no tenemos disponible: Arepa con queso.',
    );
    // El menú se recargó: la arepa aparece marcada y no se puede continuar
    expect(
      await within(panel).findByText('No disponible: quítalo para continuar'),
    ).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Continuar' })).toBeDisabled();
    // El carrito NO se vació
    expect(localStorage.getItem(CLAVE_CARRITO)).not.toBeNull();
  });

  it('si el restaurante cerró, muestra el mensaje de la API y conserva lo escrito', async () => {
    simularApi({
      crearPedido: {
        estado: 409,
        cuerpo: {
          error: {
            codigo: 'RESTAURANTE_CERRADO',
            mensaje: 'El restaurante está cerrado en este momento. Revisa el horario de atención.',
          },
        },
      },
    });
    const { usuario, panel } = await abrirPanelConArepas();
    await llenarDatos(usuario);

    await usuario.click(confirmar());

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'El restaurante está cerrado en este momento.',
    );
    expect(screen.getByLabelText('Tu nombre')).toHaveValue('  Ana Pérez ');
    expect(localStorage.getItem(CLAVE_CARRITO)).not.toBeNull();
  });

  it('"Volver al pedido" conserva los datos escritos', async () => {
    simularApi();
    const { usuario } = await abrirPanelConArepas();
    await llenarDatos(usuario);

    await usuario.click(screen.getByRole('button', { name: '← Volver al pedido' }));
    expect(screen.getByRole('heading', { name: 'Tu pedido' })).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByLabelText('Tu nombre')).toHaveValue('  Ana Pérez ');
  });

  it('con el restaurante cerrado no se puede continuar', async () => {
    simularApi({ perfil: { estado: 200, cuerpo: { ...perfilDePrueba, abiertoAhora: false } } });
    await abrirPanelConArepas();

    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });
});
