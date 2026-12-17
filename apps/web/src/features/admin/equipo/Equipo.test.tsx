/**
 * Pruebas de la pantalla del equipo (slice #12, solo ADMIN).
 * La sesión de prueba es duena@fonda.test (ADMIN).
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../../App';
import {
  ID_ANTIGUO,
  ID_COCINA,
  equipoDePrueba,
  sesionAdminDePrueba,
  sesionOperadorDePrueba,
  simularApi,
} from '../../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../../shared/pruebas/renderizar';

const comoAdmin = { estado: 200, cuerpo: sesionAdminDePrueba };
const FRASE = 'pollo asado con papas';

async function abrirEquipo() {
  renderizarConProveedores(<App />, { ruta: '/admin/equipo' });
  await screen.findByRole('heading', { name: 'Equipo' });
  return screen.findByRole('list', { name: 'Personas del equipo' });
}

const fila = (email: string) => screen.getByRole('listitem', { name: email });

describe('Equipo en el panel', () => {
  it('el ADMIN ve el enlace "Equipo" y la lista: su fila sin acciones, la desactivada marcada', async () => {
    simularApi({ sesion: comoAdmin });
    renderizarConProveedores(<App />, { ruta: '/admin/catalogo' });

    await userEvent.click(await screen.findByRole('link', { name: 'Equipo' }));
    const lista = await screen.findByRole('list', { name: 'Personas del equipo' });

    expect(within(lista).getAllByRole('listitem')).toHaveLength(3);
    const propia = fila('duena@fonda.test');
    expect(within(propia).getByText('Tú')).toBeInTheDocument();
    expect(within(propia).queryByRole('button')).not.toBeInTheDocument();
    expect(within(propia).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(fila('antiguo@fonda.test')).getByText('Desactivada')).toBeInTheDocument();
    expect(within(fila('cocina@fonda.test')).getByRole('combobox')).toHaveValue('OPERADOR');
  });

  it('el OPERADOR no ve el enlace, y si entra a la URL ve el aviso (sin pedir la lista)', async () => {
    const api = simularApi({ sesion: { estado: 200, cuerpo: sesionOperadorDePrueba } });
    renderizarConProveedores(<App />, { ruta: '/admin/equipo' });

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Equipo' })).not.toBeInTheDocument();
    expect(api.rutasPedidas()).not.toContain('/api/v1/admin/usuarios');
  });

  it('agregar persona: envía email normalizado, rol y contraseña; cierra el formulario', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        'POST /api/v1/admin/usuarios': {
          estado: 201,
          cuerpo: { ...equipoDePrueba[1]!, id: ID_COCINA, email: 'mesero@fonda.test' },
        },
      },
    });
    await abrirEquipo();

    await usuario.click(screen.getByRole('button', { name: 'Agregar persona' }));
    const formulario = screen.getByRole('form', { name: 'Agregar persona' });
    await usuario.type(within(formulario).getByLabelText('Email'), ' Mesero@Fonda.test ');
    await usuario.selectOptions(within(formulario).getByLabelText('Rol'), 'Administrador');
    await usuario.type(within(formulario).getByLabelText('Contraseña inicial'), FRASE);
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(screen.queryByRole('form', { name: 'Agregar persona' })).not.toBeInTheDocument(),
    );
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'POST',
        ruta: '/api/v1/admin/usuarios',
        cuerpo: { email: 'mesero@fonda.test', rol: 'ADMIN', contrasena: FRASE },
      },
    ]);
  });

  it('la contraseña está oculta por defecto y "Mostrar" la deja leer', async () => {
    const usuario = userEvent.setup();
    simularApi({ sesion: comoAdmin });
    await abrirEquipo();

    await usuario.click(screen.getByRole('button', { name: 'Agregar persona' }));
    const campo = screen.getByLabelText('Contraseña inicial');
    expect(campo).toHaveAttribute('type', 'password');
    expect(campo).toHaveAttribute('autocomplete', 'new-password');

    await usuario.click(screen.getByRole('button', { name: 'Mostrar' }));

    expect(campo).toHaveAttribute('type', 'text');
  });

  it('una contraseña corta se avisa SIN llamar a la API', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({ sesion: comoAdmin });
    await abrirEquipo();

    await usuario.click(screen.getByRole('button', { name: 'Agregar persona' }));
    await usuario.type(screen.getByLabelText('Email'), 'mesero@fonda.test');
    await usuario.type(screen.getByLabelText('Contraseña inicial'), 'Clave123!');
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Usa al menos 12 caracteres')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña inicial')).toHaveAttribute('aria-invalid', 'true');
    expect(api.cambiosEnviados()).toEqual([]);
  });

  it('email ya usado (409 EMAIL_EN_USO): el mensaje aparece junto al campo email', async () => {
    const usuario = userEvent.setup();
    simularApi({
      sesion: comoAdmin,
      rutas: {
        'POST /api/v1/admin/usuarios': {
          estado: 409,
          cuerpo: {
            error: {
              codigo: 'EMAIL_EN_USO',
              mensaje: 'Ya existe un usuario con ese email.',
              detalles: { campo: 'email' },
            },
          },
        },
      },
    });
    await abrirEquipo();

    await usuario.click(screen.getByRole('button', { name: 'Agregar persona' }));
    await usuario.type(screen.getByLabelText('Email'), 'cocina@fonda.test');
    await usuario.type(screen.getByLabelText('Contraseña inicial'), FRASE);
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Ya existe un usuario con ese email.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('desactivar pide confirmación: "Cancelar" no envía nada, "Sí, desactivar" sí', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        [`PATCH /api/v1/admin/usuarios/${ID_COCINA}`]: {
          estado: 200,
          cuerpo: { ...equipoDePrueba[1]!, activo: false },
        },
      },
    });
    await abrirEquipo();
    const cocina = fila('cocina@fonda.test');

    await usuario.click(within(cocina).getByRole('button', { name: 'Desactivar' }));
    await usuario.click(within(cocina).getByRole('button', { name: 'Cancelar' }));
    expect(api.cambiosEnviados()).toEqual([]);

    await usuario.click(within(cocina).getByRole('button', { name: 'Desactivar' }));
    const confirmacion = within(cocina).getByRole('group', {
      name: 'Confirmar desactivar a cocina@fonda.test',
    });
    expect(confirmacion).toHaveTextContent('sus sesiones abiertas se cerrarán');
    await usuario.click(within(confirmacion).getByRole('button', { name: 'Sí, desactivar' }));

    expect(await within(cocina).findByRole('status')).toHaveTextContent(
      'Sus sesiones abiertas se cerraron',
    );
    expect(api.cambiosEnviados()).toEqual([
      { metodo: 'PATCH', ruta: `/api/v1/admin/usuarios/${ID_COCINA}`, cuerpo: { activo: false } },
    ]);
  });

  it('reactivar y cambiar el rol se envían directo (solo el campo que cambia)', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        [`PATCH /api/v1/admin/usuarios/${ID_ANTIGUO}`]: {
          estado: 200,
          cuerpo: { ...equipoDePrueba[2]!, activo: true },
        },
        [`PATCH /api/v1/admin/usuarios/${ID_COCINA}`]: {
          estado: 200,
          cuerpo: { ...equipoDePrueba[1]!, rol: 'ADMIN' },
        },
      },
    });
    await abrirEquipo();

    await usuario.click(
      within(fila('antiguo@fonda.test')).getByRole('button', { name: 'Reactivar' }),
    );
    await usuario.selectOptions(
      screen.getByRole('combobox', { name: 'Rol de cocina@fonda.test' }),
      'Administrador',
    );

    await waitFor(() => expect(api.cambiosEnviados()).toHaveLength(2));
    expect(api.cambiosEnviados()).toEqual([
      { metodo: 'PATCH', ruta: `/api/v1/admin/usuarios/${ID_ANTIGUO}`, cuerpo: { activo: true } },
      { metodo: 'PATCH', ruta: `/api/v1/admin/usuarios/${ID_COCINA}`, cuerpo: { rol: 'ADMIN' } },
    ]);
  });

  it('restablecer contraseña: valida, envía y confirma que sus sesiones se cerraron', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        [`PUT /api/v1/admin/usuarios/${ID_COCINA}/contrasena`]: { estado: 204, cuerpo: null },
      },
    });
    await abrirEquipo();
    const cocina = fila('cocina@fonda.test');

    await usuario.click(within(cocina).getByRole('button', { name: 'Restablecer contraseña' }));
    const formulario = within(cocina).getByRole('form', {
      name: 'Restablecer contraseña de cocina@fonda.test',
    });
    await usuario.type(within(formulario).getByLabelText('Nueva contraseña'), 'corta');
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));
    expect(await within(formulario).findByText('Usa al menos 12 caracteres')).toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([]);

    const campo = within(formulario).getByLabelText('Nueva contraseña');
    await usuario.clear(campo);
    await usuario.type(campo, FRASE);
    await usuario.click(within(formulario).getByRole('button', { name: 'Guardar' }));

    expect(await within(cocina).findByRole('status')).toHaveTextContent('Contraseña restablecida');
    expect(within(cocina).queryByRole('form')).not.toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'PUT',
        ruta: `/api/v1/admin/usuarios/${ID_COCINA}/contrasena`,
        cuerpo: { contrasena: FRASE },
      },
    ]);
  });

  it('si la API rechaza un cambio, se muestra su mensaje en la fila', async () => {
    const usuario = userEvent.setup();
    simularApi({
      sesion: comoAdmin,
      rutas: {
        [`PATCH /api/v1/admin/usuarios/${ID_COCINA}`]: {
          estado: 403,
          cuerpo: {
            error: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción.' },
          },
        },
      },
    });
    await abrirEquipo();

    await usuario.selectOptions(
      screen.getByRole('combobox', { name: 'Rol de cocina@fonda.test' }),
      'Administrador',
    );

    expect(await within(fila('cocina@fonda.test')).findByRole('alert')).toHaveTextContent(
      'No tienes permiso para esta acción.',
    );
  });
});
