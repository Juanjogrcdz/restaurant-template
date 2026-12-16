/**
 * Pruebas de la pantalla del perfil del restaurante (solo ADMIN).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../../../App';
import {
  perfilDePrueba,
  sesionAdminDePrueba,
  simularApi,
} from '../../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../../shared/pruebas/renderizar';

const comoAdmin = { estado: 200, cuerpo: sesionAdminDePrueba };
const PUT_PERFIL = 'PUT /api/v1/admin/restaurante';

async function abrirPerfil() {
  renderizarConProveedores(<App />, { ruta: '/admin/perfil' });
  return screen.findByRole('heading', { name: 'Perfil del restaurante' });
}

describe('Perfil del restaurante en el panel', () => {
  it('guardar envía TODO el perfil validado y el panel cambia de color en el acto', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      // La API responde con el perfil ya guardado (normalizado)
      rutas: {
        [PUT_PERFIL]: (cuerpo) => ({
          estado: 200,
          cuerpo: { ...perfilDePrueba, ...(cuerpo as object), abiertoAhora: true },
        }),
      },
    });
    await abrirPerfil();

    const telefono = screen.getByLabelText('WhatsApp para pedidos');
    await usuario.clear(telefono);
    await usuario.type(telefono, '+57 310 555 0101');
    fireEvent.input(screen.getByLabelText('Color principal'), { target: { value: '#0a7d3b' } });
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Cambios guardados');
    const [envio] = api.cambiosEnviados();
    expect(envio).toMatchObject({
      metodo: 'PUT',
      ruta: '/api/v1/admin/restaurante',
      cuerpo: { telefonoWhatsapp: '573105550101', colorPrimarioHex: '#0A7D3B' },
    });
    expect((envio?.cuerpo as { horarios: unknown[] }).horarios).toHaveLength(7);
    expect(envio?.cuerpo).not.toHaveProperty('abiertoAhora');
    // El tema se aplicó con la respuesta: el panel ya usa el color nuevo
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--tema-primario')).toBe('#0A7D3B'),
    );
    // El campo muestra lo que quedó guardado (normalizado)
    expect(telefono).toHaveValue('573105550101');
  });

  it('abrir el lunes (día de descanso) envía su nuevo turno', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoAdmin,
      rutas: { [PUT_PERFIL]: { estado: 200, cuerpo: perfilDePrueba } },
    });
    await abrirPerfil();

    const lunes = screen.getByRole('group', { name: 'Lunes' });
    expect(within(lunes).getByLabelText('Apertura del Lunes')).toBeDisabled();
    await usuario.click(within(lunes).getByLabelText('Cerrado'));
    fireEvent.change(within(lunes).getByLabelText('Apertura del Lunes'), {
      target: { value: '11:00' },
    });
    fireEvent.change(within(lunes).getByLabelText('Cierre del Lunes'), {
      target: { value: '15:00' },
    });
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(api.cambiosEnviados()).toHaveLength(1));
    const { horarios } = api.cambiosEnviados()[0]!.cuerpo as {
      horarios: { diaSemana: number }[];
    };
    expect(horarios.find((turno) => turno.diaSemana === 1)).toEqual({
      diaSemana: 1,
      horaApertura: '11:00',
      horaCierre: '15:00',
      cerrado: false,
    });
  });

  it('una zona horaria inventada se marca en su campo y NO se envía nada', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({ sesion: comoAdmin });
    await abrirPerfil();

    const zona = screen.getByLabelText('Zona horaria');
    await usuario.clear(zona);
    await usuario.type(zona, 'Marte/Base');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(screen.getByText('Zona horaria desconocida')).toBeInTheDocument();
    expect(zona).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Revisa los campos marcados.');
    expect(api.cambiosEnviados()).toEqual([]);
  });

  it('muestra un ejemplo de precio con la moneda y el formato escritos', async () => {
    const usuario = userEvent.setup();
    simularApi({ sesion: comoAdmin });
    await abrirPerfil();

    expect(screen.getByText(/Así se verá un precio: \$\s32\.000/)).toBeInTheDocument();
    const moneda = screen.getByLabelText('Moneda');
    await usuario.clear(moneda);
    await usuario.type(moneda, 'usd');
    const formato = screen.getByLabelText('Formato regional');
    await usuario.clear(formato);
    await usuario.type(formato, 'en-US');

    expect(screen.getByText('Así se verá un precio: $32,000')).toBeInTheDocument();
  });

  it('si la API rechaza un campo (400 VALIDACION), el error aparece en ESE campo', async () => {
    const usuario = userEvent.setup();
    simularApi({
      sesion: comoAdmin,
      rutas: {
        [PUT_PERFIL]: {
          estado: 400,
          cuerpo: {
            error: {
              codigo: 'VALIDACION',
              mensaje: 'Los datos enviados no son válidos',
              detalles: {
                formErrors: [],
                fieldErrors: { direccionTexto: ['Dirección rechazada'] },
              },
            },
          },
        },
      },
    });
    await abrirPerfil();

    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Dirección rechazada')).toBeInTheDocument();
    expect(screen.getByLabelText('Dirección')).toHaveAttribute('aria-invalid', 'true');
  });
});
