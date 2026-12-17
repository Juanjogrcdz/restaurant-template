/**
 * Pruebas de la pantalla del catálogo en el panel, con la App real.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../../App';
import {
  catalogoAdminDePrueba,
  ID_AREPA,
  ID_BEBIDAS,
  ID_ENTRADAS,
  ID_POSTRES,
  sesionAdminDePrueba,
  sesionOperadorDePrueba,
  simularApi,
} from '../../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../../shared/pruebas/renderizar';

const comoAdmin = { estado: 200, cuerpo: sesionAdminDePrueba };
const comoOperador = { estado: 200, cuerpo: sesionOperadorDePrueba };

async function abrirCatalogo() {
  renderizarConProveedores(<App />, { ruta: '/admin/catalogo' });
  return screen.findByRole('region', { name: 'Entradas' });
}

const plato = (cambios: object) => ({
  ...catalogoAdminDePrueba.categorias[0]!.platos[0]!,
  ...cambios,
});

describe('Catálogo del panel', () => {
  it('muestra todas las categorías (también las ocultas), precios y estado de cada plato', async () => {
    simularApi({ sesion: comoAdmin });

    await abrirCatalogo();

    const bebidas = screen.getByRole('region', { name: 'Bebidas' });
    expect(within(bebidas).getByText('Oculta')).toBeInTheDocument();
    expect(within(bebidas).getByText('0 platos')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Disponible: Arepa con queso' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Disponible: Flan de coco' })).not.toBeChecked();
    // Precio con el formato del restaurante y etiquetas por su NOMBRE (no el slug)
    expect(screen.getByText(/\$\s8\.000 · Vegetariano/)).toBeInTheDocument();
  });

  it('el OPERADOR marca un plato como agotado, pero no ve los botones de edición', async () => {
    const api = simularApi({
      sesion: comoOperador,
      rutas: {
        [`PATCH /api/v1/admin/platos/${ID_AREPA}/disponibilidad`]: {
          estado: 200,
          cuerpo: { id: ID_AREPA, disponible: false },
        },
      },
    });
    await abrirCatalogo();

    expect(screen.queryByRole('button', { name: 'Nueva categoría' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Editar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Subir/ })).not.toBeInTheDocument();

    const interruptor = screen.getByRole('switch', { name: 'Disponible: Arepa con queso' });
    await userEvent.click(interruptor);

    await waitFor(() => expect(interruptor).not.toBeChecked());
    expect(interruptor).toHaveTextContent('Agotado');
    // Envía el valor DESEADO, no "invierte"
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'PATCH',
        ruta: `/api/v1/admin/platos/${ID_AREPA}/disponibilidad`,
        cuerpo: { disponible: false },
      },
    ]);
  });

  it('si la API rechaza el cambio de disponibilidad, el interruptor vuelve y explica', async () => {
    simularApi({
      sesion: comoOperador,
      rutas: {
        [`PATCH /api/v1/admin/platos/${ID_AREPA}/disponibilidad`]: {
          estado: 404,
          cuerpo: { error: { codigo: 'PLATO_NO_ENCONTRADO', mensaje: 'El plato no existe.' } },
        },
      },
    });
    await abrirCatalogo();

    const interruptor = screen.getByRole('switch', { name: 'Disponible: Arepa con queso' });
    await userEvent.click(interruptor);

    expect(await screen.findByRole('alert')).toHaveTextContent('El plato no existe.');
    expect(interruptor).toBeChecked();
  });

  it('crear un plato: el precio 0 se avisa sin llamar a la API; luego se envía lo validado', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        'POST /api/v1/admin/platos': {
          estado: 201,
          cuerpo: plato({ id: crypto.randomUUID(), nombre: 'Patacón', precio: '12000.00' }),
        },
      },
    });
    await abrirCatalogo();

    await usuario.click(screen.getByRole('button', { name: 'Agregar plato a Entradas' }));
    const formulario = screen.getByRole('form', { name: 'Nuevo plato' });
    await usuario.type(within(formulario).getByLabelText('Nombre'), '  Patacón ');
    await usuario.type(within(formulario).getByLabelText('Precio'), '0');
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    expect(within(formulario).getByText('El precio debe ser mayor que cero')).toBeInTheDocument();
    expect(within(formulario).getByLabelText('Precio')).toHaveAttribute('aria-invalid', 'true');
    expect(api.cambiosEnviados()).toEqual([]);

    await usuario.clear(within(formulario).getByLabelText('Precio'));
    await usuario.type(within(formulario).getByLabelText('Precio'), '12000');
    await usuario.click(within(formulario).getByLabelText('Picante'));
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Nuevo plato' })).not.toBeInTheDocument(),
    );
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'POST',
        ruta: '/api/v1/admin/platos',
        cuerpo: {
          categoriaId: ID_ENTRADAS,
          nombre: 'Patacón',
          descripcion: null,
          precio: '12000',
          imagenUrl: null,
          etiquetas: ['picante'],
        },
      },
    ]);
  });

  it('editar un plato: el formulario trae sus datos y un error de negocio de la API se muestra', async () => {
    const usuario = userEvent.setup();
    simularApi({
      sesion: comoAdmin,
      rutas: {
        [`PUT /api/v1/admin/platos/${ID_AREPA}`]: {
          estado: 422,
          cuerpo: {
            error: {
              codigo: 'CATEGORIA_INVALIDA',
              mensaje: 'La categoría elegida no existe.',
              detalles: { categoriaId: 1 },
            },
          },
        },
      },
    });
    await abrirCatalogo();

    await usuario.click(screen.getByRole('button', { name: 'Editar Arepa con queso' }));
    const formulario = screen.getByRole('form', { name: 'Editar Arepa con queso' });
    expect(within(formulario).getByLabelText('Nombre')).toHaveValue('Arepa con queso');
    expect(within(formulario).getByLabelText('Precio')).toHaveValue('8000.00');
    expect(within(formulario).getByLabelText('Vegetariano')).toBeChecked();

    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    expect(await within(formulario).findByRole('alert')).toHaveTextContent(
      'La categoría elegida no existe.',
    );
  });

  it('una imagen que no es https se rechaza en el formulario', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({ sesion: comoAdmin });
    await abrirCatalogo();

    await usuario.click(screen.getByRole('button', { name: 'Editar Arepa con queso' }));
    const formulario = screen.getByRole('form', { name: 'Editar Arepa con queso' });
    await usuario.type(
      within(formulario).getByLabelText('Enlace de la imagen (opcional)'),
      'javascript:alert(1)',
    );
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    expect(within(formulario).getByText('Usa un enlace https válido')).toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([]);
  });

  it('bajar una categoría envía el orden COMPLETO', async () => {
    const api = simularApi({
      sesion: comoAdmin,
      rutas: { 'PUT /api/v1/admin/categorias/orden': { estado: 200, cuerpo: [] } },
    });
    await abrirCatalogo();

    expect(screen.getByRole('button', { name: 'Subir Entradas' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Bajar Bebidas' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Bajar Entradas' }));

    await waitFor(() =>
      expect(api.cambiosEnviados()).toEqual([
        {
          metodo: 'PUT',
          ruta: '/api/v1/admin/categorias/orden',
          cuerpo: { ids: [ID_POSTRES, ID_ENTRADAS, ID_BEBIDAS] },
        },
      ]),
    );
  });

  it('ocultar una categoría desde su formulario', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        [`PUT /api/v1/admin/categorias/${ID_POSTRES}`]: {
          estado: 200,
          cuerpo: { id: ID_POSTRES, nombre: 'Postres', ordenVisual: 1, activa: false },
        },
      },
    });
    await abrirCatalogo();

    await usuario.click(screen.getByRole('button', { name: 'Editar categoría Postres' }));
    const formulario = screen.getByRole('form', { name: 'Editar categoría Postres' });
    await usuario.click(within(formulario).getByLabelText('Visible en el menú'));
    expect(
      within(formulario).getByText(/ni la categoría ni sus platos se ven/),
    ).toBeInTheDocument();
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(api.cambiosEnviados()).toEqual([
        {
          metodo: 'PUT',
          ruta: `/api/v1/admin/categorias/${ID_POSTRES}`,
          cuerpo: { nombre: 'Postres', activa: false },
        },
      ]),
    );
  });

  it('crear una categoría', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        'POST /api/v1/admin/categorias': {
          estado: 201,
          cuerpo: { id: 9, nombre: 'Sopas', ordenVisual: 3, activa: true },
        },
      },
    });
    await abrirCatalogo();

    await usuario.click(screen.getByRole('button', { name: 'Nueva categoría' }));
    await usuario.type(screen.getByLabelText('Nombre de la categoría'), 'Sopas');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(api.cambiosEnviados()).toEqual([
        {
          metodo: 'POST',
          ruta: '/api/v1/admin/categorias',
          cuerpo: { nombre: 'Sopas', activa: true },
        },
      ]),
    );
  });
});
