/**
 * Pruebas de "Cambiar mi contraseña" (slice #13, ADMIN y OPERADOR).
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

const RUTA = 'PUT /api/v1/auth/contrasena';
const ACTUAL = 'Clave-de-hoy-123';
const NUEVA = 'pollo asado con papas';
const comoAdmin = { estado: 200, cuerpo: sesionAdminDePrueba };

async function abrir() {
  renderizarConProveedores(<App />, { ruta: '/admin/mi-contrasena' });
  await screen.findByRole('heading', { name: 'Cambiar mi contraseña' });
}

async function llenarYEnviar(actual: string, nueva: string) {
  const usuario = userEvent.setup();
  if (actual) await usuario.type(screen.getByLabelText('Contraseña actual'), actual);
  if (nueva) await usuario.type(screen.getByLabelText('Contraseña nueva'), nueva);
  await usuario.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
}

describe('Cambiar mi contraseña', () => {
  it('el OPERADOR también la encuentra: enlace en el encabezado del panel', async () => {
    simularApi({ sesion: { estado: 200, cuerpo: sesionOperadorDePrueba } });
    renderizarConProveedores(<App />, { ruta: '/admin/pedidos' });

    await userEvent.click(await screen.findByRole('link', { name: 'Cambiar mi contraseña' }));

    expect(
      await screen.findByRole('heading', { name: 'Cambiar mi contraseña' }),
    ).toBeInTheDocument();
  });

  it('envía la actual y la nueva; confirma, limpia los campos y sigue en el panel', async () => {
    const api = simularApi({ sesion: comoAdmin, rutas: { [RUTA]: comoAdmin } });
    await abrir();

    await llenarYEnviar(ACTUAL, NUEVA);

    expect(
      await screen.findByText('Listo: tu contraseña cambió y cerramos tus otras sesiones.'),
    ).toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([
      { metodo: 'PUT', ruta: '/api/v1/auth/contrasena', cuerpo: { actual: ACTUAL, nueva: NUEVA } },
    ]);
    expect(screen.getByLabelText('Contraseña actual')).toHaveValue('');
    expect(screen.getByLabelText('Contraseña nueva')).toHaveValue('');
    expect(screen.getByText('duena@fonda.test')).toBeInTheDocument();
  });

  it('los campos ayudan al gestor de contraseñas del navegador (actual, nueva y de qué cuenta)', async () => {
    simularApi({ sesion: comoAdmin });
    await abrir();

    expect(screen.getByLabelText('Contraseña actual')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    expect(screen.getByLabelText('Contraseña nueva')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    const cuenta = document.querySelector('input[autocomplete="username"]');
    expect(cuenta).toHaveValue('duena@fonda.test');
  });

  it.each([
    ['nueva corta', ACTUAL, 'corta', 'Usa al menos 12 caracteres'],
    ['nueva igual a la actual', NUEVA, NUEVA, 'La nueva contraseña debe ser distinta de la actual'],
    ['sin la actual', '', NUEVA, 'Escribe tu contraseña actual'],
  ])('valida en el navegador SIN llamar a la API: %s', async (_caso, actual, nueva, mensaje) => {
    const api = simularApi({ sesion: comoAdmin });
    await abrir();

    await llenarYEnviar(actual, nueva);

    expect(await screen.findByText(mensaje)).toBeInTheDocument();
    expect(api.cambiosEnviados()).toEqual([]);
  });

  it('contraseña actual incorrecta: el mensaje va junto a ese campo y lo vacía', async () => {
    simularApi({
      sesion: comoAdmin,
      rutas: {
        [RUTA]: {
          estado: 400,
          cuerpo: {
            error: {
              codigo: 'CONTRASENA_ACTUAL_INCORRECTA',
              mensaje: 'Tu contraseña actual no es correcta.',
            },
          },
        },
      },
    });
    await abrir();

    await llenarYEnviar('no-es-la-mia', NUEVA);

    const campo = screen.getByLabelText('Contraseña actual');
    await waitFor(() => expect(campo).toHaveAttribute('aria-invalid', 'true'));
    expect(campo).toHaveValue('');
    expect(campo).toHaveAccessibleDescription('Tu contraseña actual no es correcta.');
    expect(screen.getByLabelText('Contraseña nueva')).toHaveValue(NUEVA);
    // Sigue en el panel: un 400 no es "sesión perdida"
    expect(screen.getByText('duena@fonda.test')).toBeInTheDocument();
  });

  it('demasiados intentos: muestra el mensaje de la API', async () => {
    simularApi({
      sesion: comoAdmin,
      rutas: {
        [RUTA]: {
          estado: 429,
          cuerpo: {
            error: {
              codigo: 'DEMASIADAS_SOLICITUDES',
              mensaje: 'Demasiados intentos. Espera 15 minutos.',
            },
          },
        },
      },
    });
    await abrir();

    await llenarYEnviar(ACTUAL, NUEVA);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Demasiados intentos. Espera 15 minutos.',
    );
  });

  it('si la contraseña cambió desde otro dispositivo (409), lleva al ingreso', async () => {
    const api = simularApi({
      sesion: comoAdmin,
      rutas: {
        [RUTA]: () => {
          // Para la API, este pase ya no vale
          api.cambiar({ sesion: sinSesion });
          return {
            estado: 409,
            cuerpo: {
              error: { codigo: 'CONTRASENA_CAMBIADA', mensaje: 'Vuelve a iniciar sesión.' },
            },
          };
        },
      },
    });
    await abrir();

    await llenarYEnviar(ACTUAL, NUEVA);

    expect(
      await screen.findByRole('heading', { name: 'Panel del restaurante' }),
    ).toBeInTheDocument();
  });
});
