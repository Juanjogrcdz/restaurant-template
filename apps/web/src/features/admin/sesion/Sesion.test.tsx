/**
 * Pruebas del INGRESO al panel y de las rutas protegidas, usando la App real
 * (con su enrutador y la carga diferida del panel), como lo haría una persona.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../../App';
import {
  sesionAdminDePrueba,
  sesionOperadorDePrueba,
  simularApi,
  sinSesion,
} from '../../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../../shared/pruebas/renderizar';

const LOGIN = 'POST /api/v1/auth/login';

async function ingresar(email: string, contrasena: string) {
  const usuario = userEvent.setup();
  await usuario.type(await screen.findByLabelText('Email'), email);
  await usuario.type(screen.getByLabelText('Contraseña'), contrasena);
  await usuario.click(screen.getByRole('button', { name: 'Ingresar' }));
  return usuario;
}

describe('Ingreso al panel', () => {
  it('sin sesión, una pantalla del panel lleva al ingreso; al entrar vuelve a ESA pantalla', async () => {
    const api = simularApi({ rutas: { [LOGIN]: { estado: 200, cuerpo: sesionAdminDePrueba } } });

    renderizarConProveedores(<App />, { ruta: '/admin/perfil' });

    expect(
      await screen.findByRole('heading', { name: 'Panel del restaurante' }),
    ).toBeInTheDocument();
    await ingresar('  Duena@Fonda.TEST ', 'secreta');

    expect(
      await screen.findByRole('heading', { name: 'Perfil del restaurante' }),
    ).toBeInTheDocument();
    // Se envía el email normalizado (como lo espera la API) y la contraseña TAL CUAL
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'POST',
        ruta: '/api/v1/auth/login',
        cuerpo: { email: 'duena@fonda.test', contrasena: 'secreta' },
      },
    ]);
  });

  it('credenciales incorrectas: muestra el mensaje de la API y borra la contraseña', async () => {
    simularApi({
      rutas: {
        [LOGIN]: {
          estado: 401,
          cuerpo: {
            error: { codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Email o contraseña incorrectos.' },
          },
        },
      },
    });
    renderizarConProveedores(<App />, { ruta: '/admin/ingresar' });

    await ingresar('duena@fonda.test', 'equivocada');

    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos.');
    expect(screen.getByLabelText('Contraseña')).toHaveValue('');
  });

  it('demasiados intentos: muestra cuánto esperar (mensaje de la API)', async () => {
    simularApi({
      rutas: {
        [LOGIN]: {
          estado: 429,
          cuerpo: {
            error: {
              codigo: 'DEMASIADAS_SOLICITUDES',
              mensaje: 'Hiciste demasiadas solicitudes seguidas. Intenta de nuevo en 840 segundos.',
            },
          },
        },
      },
    });
    renderizarConProveedores(<App />, { ruta: '/admin/ingresar' });

    await ingresar('duena@fonda.test', 'otra');

    expect(await screen.findByRole('alert')).toHaveTextContent('840 segundos');
  });

  it('un email mal escrito se avisa SIN llamar a la API', async () => {
    const api = simularApi();
    renderizarConProveedores(<App />, { ruta: '/admin/ingresar' });

    await ingresar('duena-sin-arroba', 'clave');

    expect(await screen.findByText('Escribe un email válido')).toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([]);
  });

  it('?volver hacia otro sitio se ignora: tras ingresar va al catálogo', async () => {
    simularApi({ rutas: { [LOGIN]: { estado: 200, cuerpo: sesionAdminDePrueba } } });
    renderizarConProveedores(<App />, {
      ruta: '/admin/ingresar?volver=https://sitio-falso.example',
    });

    await ingresar('duena@fonda.test', 'secreta');

    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeInTheDocument();
  });

  it('con la sesión ya iniciada, /admin/ingresar lleva directo al panel', async () => {
    simularApi({ sesion: { estado: 200, cuerpo: sesionAdminDePrueba } });

    renderizarConProveedores(<App />, { ruta: '/admin/ingresar' });

    expect(await screen.findByRole('heading', { name: 'Catálogo' })).toBeInTheDocument();
  });
});

describe('Panel con sesión', () => {
  it('muestra quién está conectado y a qué hora vence su sesión (hora del restaurante)', async () => {
    simularApi({ sesion: { estado: 200, cuerpo: sesionAdminDePrueba } });

    renderizarConProveedores(<App />, { ruta: '/admin' });

    expect(await screen.findByText('duena@fonda.test')).toBeInTheDocument();
    expect(
      await screen.findByText(/Administrador · Tu sesión vence a las 12:00/),
    ).toBeInTheDocument();
  });

  it('el OPERADOR no ve "Perfil" en el menú, y si entra a la URL ve un aviso', async () => {
    simularApi({ sesion: { estado: 200, cuerpo: sesionOperadorDePrueba } });

    renderizarConProveedores(<App />, { ruta: '/admin/perfil' });

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta sección' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Perfil del restaurante' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Catálogo' })).toBeInTheDocument();
  });

  it('cerrar sesión avisa a la API y vuelve al ingreso', async () => {
    const api = simularApi({ sesion: { estado: 200, cuerpo: sesionAdminDePrueba } });
    renderizarConProveedores(<App />, { ruta: '/admin/catalogo' });

    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));

    expect(
      await screen.findByRole('heading', { name: 'Panel del restaurante' }),
    ).toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([
      { metodo: 'POST', ruta: '/api/v1/auth/logout', cuerpo: undefined },
    ]);
  });

  it('si la API responde SIN_SESION a mitad de una tarea (venció), lleva al ingreso', async () => {
    const api = simularApi({
      sesion: { estado: 200, cuerpo: sesionAdminDePrueba },
      rutas: { 'GET /api/v1/admin/catalogo': sinSesion },
    });
    renderizarConProveedores(<App />, { ruta: '/admin/catalogo' });

    // La API ya no reconoce la cookie: también responderá 401 a "¿quién soy?"
    api.cambiar({ sesion: sinSesion, rutas: { 'GET /api/v1/admin/catalogo': sinSesion } });

    expect(
      await screen.findByRole('heading', { name: 'Panel del restaurante' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeInTheDocument());
  });
});
