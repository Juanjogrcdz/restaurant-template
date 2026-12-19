/**
 * Pruebas de la vista de operación de pedidos (slices #9 y #10 en la web).
 * Sesión de prueba: cocina@fonda.test (OPERADOR), salvo que se diga otra cosa.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../App';
import {
  filtrarPedidos,
  ID_PEDIDO_EN_PROCESO,
  ID_PEDIDO_PENDIENTE,
  pedidoOperacion,
  pedidosOperacionDePrueba,
  sesionOperadorDePrueba,
  simularApi,
} from '../../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../../shared/pruebas/renderizar';

const comoOperador = { estado: 200, cuerpo: sesionOperadorDePrueba };
const RUTA = '/api/v1/admin/pedidos';

async function abrirPedidos() {
  renderizarConProveedores(<App />, { ruta: '/admin/pedidos' });
  return screen.findByRole('list', { name: 'Lista de pedidos' });
}

const tarjeta = (codigo: string) => screen.getByRole('listitem', { name: codigo });

afterEach(() => {
  vi.useRealTimers();
});

describe('Pedidos en el panel', () => {
  it('el OPERADOR llega desde el menú; por defecto ve "Por atender" con todos los datos', async () => {
    const api = simularApi({ sesion: comoOperador });
    renderizarConProveedores(<App />, { ruta: '/admin/catalogo' });

    await userEvent.click(await screen.findByRole('link', { name: 'Pedidos' }));
    const lista = await screen.findByRole('list', { name: 'Lista de pedidos' });

    expect(api.urlsPedidas(RUTA)[0]?.searchParams.get('estado')).toBe(
      'PENDIENTE_PAGO,EN_PROCESO,PAGADO',
    );
    expect(screen.getByRole('button', { name: 'Por atender' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const codigos = within(lista)
      .getAllByRole('listitem', { name: /^PED-/ })
      .map((t) => within(t).getByText(/^PED-/).textContent);
    expect(codigos).toEqual(['PED-AB2CD', 'PED-EF3GH']);

    const maria = tarjeta('PED-AB2CD');
    expect(within(maria).getByText('Pendiente de pago')).toBeInTheDocument();
    expect(within(maria).getByText('María Pérez')).toBeInTheDocument();
    expect(within(maria).getByRole('link', { name: '+57 300 111 2233' })).toHaveAttribute(
      'href',
      'tel:+573001112233',
    );
    expect(within(maria).getByText(/Calle 10 # 20-30/)).toBeInTheDocument();
    expect(within(maria).getByText(/Arepa con queso/)).toBeInTheDocument();
    expect(within(maria).getByText('“Sin sal”')).toBeInTheDocument();
    expect(within(maria).getByText(/Timbre dañado/)).toBeInTheDocument();
    // Hora del RESTAURANTE (Bogotá, UTC-5), no la del computador que corre la prueba
    expect(within(maria).getByText(/12:05/)).toBeInTheDocument();
    expect(within(tarjeta('PED-EF3GH')).getByText('Recoge en el local')).toBeInTheDocument();
  });

  it('solo dibuja los botones que permite la máquina de estados', async () => {
    simularApi({ sesion: comoOperador });
    await abrirPedidos();

    const botones = (codigo: string) =>
      within(tarjeta(codigo))
        .queryAllByRole('button')
        .map((b) => b.textContent);
    expect(botones('PED-AB2CD')).toEqual([
      'Empezar a preparar',
      'Marcar pagado',
      'Cancelar pedido',
    ]);
    expect(botones('PED-EF3GH')).toEqual(['Marcar pagado', 'Cancelar pedido']);

    await userEvent.click(screen.getByRole('button', { name: 'Todos' }));
    await screen.findByRole('listitem', { name: 'PED-JK4MN' });
    expect(botones('PED-JK4MN')).toEqual([]); // ENTREGADO: final
    expect(botones('PED-PQ5RS')).toEqual([]); // CANCELADO: final
  });

  it('las pestañas piden al servidor el estado elegido ("Todos" no filtra)', async () => {
    const api = simularApi({ sesion: comoOperador });
    await abrirPedidos();

    await userEvent.click(screen.getByRole('button', { name: 'Entregados' }));
    await screen.findByRole('listitem', { name: 'PED-JK4MN' });
    expect(screen.queryByRole('listitem', { name: 'PED-AB2CD' })).not.toBeInTheDocument();
    expect(api.urlsPedidas(RUTA).at(-1)?.searchParams.get('estado')).toBe('ENTREGADO');

    await userEvent.click(screen.getByRole('button', { name: 'Todos' }));
    await screen.findByRole('listitem', { name: 'PED-PQ5RS' });
    expect(api.urlsPedidas(RUTA).at(-1)?.searchParams.has('estado')).toBe(false);
  });

  it('avanzar: envía el estado que se VE como "desde", avisa y recarga la lista', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoOperador,
      rutas: {
        [`PATCH ${RUTA}/${ID_PEDIDO_PENDIENTE}/estado`]: {
          estado: 200,
          cuerpo: {
            id: ID_PEDIDO_PENDIENTE,
            codigoCorto: 'PED-AB2CD',
            estado: 'PAGADO',
            actualizadoEn: '2026-12-01T17:10:00.000Z',
          },
        },
      },
    });
    await abrirPedidos();
    const pedidosAntes = api.urlsPedidas(RUTA).length;

    await usuario.click(
      within(tarjeta('PED-AB2CD')).getByRole('button', { name: 'Marcar pagado' }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent('PED-AB2CD: Pagado.');
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'PATCH',
        ruta: `${RUTA}/${ID_PEDIDO_PENDIENTE}/estado`,
        cuerpo: { desde: 'PENDIENTE_PAGO', estado: 'PAGADO' },
      },
    ]);
    await waitFor(() => expect(api.urlsPedidas(RUTA).length).toBeGreaterThan(pedidosAntes));
  });

  it('cancelar pide confirmación: "No, volver" no envía nada; "Sí, cancelar" sí', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoOperador,
      rutas: {
        [`PATCH ${RUTA}/${ID_PEDIDO_EN_PROCESO}/estado`]: {
          estado: 200,
          cuerpo: {
            id: ID_PEDIDO_EN_PROCESO,
            codigoCorto: 'PED-EF3GH',
            estado: 'CANCELADO',
            actualizadoEn: '2026-12-01T17:10:00.000Z',
          },
        },
      },
    });
    await abrirPedidos();
    const juan = tarjeta('PED-EF3GH');

    await usuario.click(within(juan).getByRole('button', { name: 'Cancelar pedido' }));
    const confirmar = within(juan).getByRole('group', { name: 'Confirmar cancelar PED-EF3GH' });
    expect(confirmar).toHaveTextContent('No se puede deshacer');
    // Mientras se confirma, no quedan otros botones a mano
    expect(within(juan).queryByRole('button', { name: 'Marcar pagado' })).not.toBeInTheDocument();
    await usuario.click(within(confirmar).getByRole('button', { name: 'No, volver' }));
    expect(api.cambiosEnviados()).toEqual([]);

    await usuario.click(within(juan).getByRole('button', { name: 'Cancelar pedido' }));
    await usuario.click(within(juan).getByRole('button', { name: 'Sí, cancelar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('PED-EF3GH: Cancelado.');
    expect(api.cambiosEnviados()).toEqual([
      {
        metodo: 'PATCH',
        ruta: `${RUTA}/${ID_PEDIDO_EN_PROCESO}/estado`,
        cuerpo: { desde: 'EN_PROCESO', estado: 'CANCELADO' },
      },
    ]);
  });

  it('PEDIDO_DESACTUALIZADO: muestra el aviso y redibuja los botones con el estado real', async () => {
    const usuario = userEvent.setup();
    const mensaje =
      'Alguien cambió este pedido mientras lo mirabas: ahora está pagado. Revísalo antes de seguir.';
    const api = simularApi({
      sesion: comoOperador,
      rutas: {
        [`PATCH ${RUTA}/${ID_PEDIDO_PENDIENTE}/estado`]: {
          estado: 409,
          cuerpo: {
            error: {
              codigo: 'PEDIDO_DESACTUALIZADO',
              mensaje,
              detalles: { estadoActual: 'PAGADO' },
            },
          },
        },
      },
    });
    await abrirPedidos();
    // Lo que la API YA tiene (otra persona lo marcó pagado)
    const realidad = pedidosOperacionDePrueba.map((p) =>
      p.id === ID_PEDIDO_PENDIENTE ? { ...p, estado: 'PAGADO' as const } : p,
    );
    api.cambiar({
      sesion: comoOperador,
      rutas: {
        [`PATCH ${RUTA}/${ID_PEDIDO_PENDIENTE}/estado`]: {
          estado: 409,
          cuerpo: { error: { codigo: 'PEDIDO_DESACTUALIZADO', mensaje } },
        },
        [`GET ${RUTA}`]: (_cuerpo, url) => ({ estado: 200, cuerpo: filtrarPedidos(realidad, url) }),
      },
    });

    await usuario.click(
      within(tarjeta('PED-AB2CD')).getByRole('button', { name: 'Empezar a preparar' }),
    );

    expect(await within(tarjeta('PED-AB2CD')).findByRole('alert')).toHaveTextContent(mensaje);
    await within(tarjeta('PED-AB2CD')).findByText('Pagado');
    const botones = within(tarjeta('PED-AB2CD'))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(botones).toEqual(['Marcar entregado']);
  });

  it('un error que no es de desfase (sin red) se muestra y no recarga la lista', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      sesion: comoOperador,
      rutas: {
        [`PATCH ${RUTA}/${ID_PEDIDO_PENDIENTE}/estado`]: {
          estado: 429,
          cuerpo: { error: { codigo: 'DEMASIADAS_SOLICITUDES', mensaje: 'Espera un momento.' } },
        },
      },
    });
    await abrirPedidos();
    const pedidosAntes = api.urlsPedidas(RUTA).length;

    await usuario.click(
      within(tarjeta('PED-AB2CD')).getByRole('button', { name: 'Marcar pagado' }),
    );

    expect(await within(tarjeta('PED-AB2CD')).findByRole('alert')).toHaveTextContent(
      'Espera un momento.',
    );
    expect(api.urlsPedidas(RUTA)).toHaveLength(pedidosAntes);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('buscar: una sola petición al dejar de escribir, con el texto completo', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({ sesion: comoOperador });
    await abrirPedidos();

    await usuario.type(
      screen.getByRole('searchbox', { name: 'Buscar por código o nombre' }),
      'juan',
    );

    await waitFor(() =>
      expect(screen.queryByRole('listitem', { name: 'PED-AB2CD' })).not.toBeInTheDocument(),
    );
    expect(tarjeta('PED-EF3GH')).toBeInTheDocument();
    const busquedas = api
      .urlsPedidas(RUTA)
      .map((u) => u.searchParams.get('q'))
      .filter(Boolean);
    expect(busquedas).toEqual(['juan']);
  });

  it('sin resultados: lo dice con la búsqueda escrita', async () => {
    simularApi({ sesion: comoOperador });
    await abrirPedidos();

    await userEvent.type(screen.getByRole('searchbox'), 'zzz');

    expect(await screen.findByText('Ningún pedido coincide con «zzz».')).toBeInTheDocument();
  });

  it('"Cargar más" pide la página siguiente con el cursor y la agrega al final', async () => {
    const usuario = userEvent.setup();
    const [primero, segundo] = pedidosOperacionDePrueba;
    const api = simularApi({
      sesion: comoOperador,
      rutas: {
        [`GET ${RUTA}`]: (_cuerpo, url) =>
          url.searchParams.get('cursor') === 'CURSOR-1'
            ? { estado: 200, cuerpo: { pedidos: [segundo], siguienteCursor: null } }
            : { estado: 200, cuerpo: { pedidos: [primero], siguienteCursor: 'CURSOR-1' } },
      },
    });
    const lista = await abrirPedidos();
    expect(within(lista).getAllByRole('listitem', { name: /^PED-/ })).toHaveLength(1);

    await usuario.click(screen.getByRole('button', { name: 'Cargar más pedidos' }));

    await within(lista).findByRole('listitem', { name: 'PED-EF3GH' });
    expect(within(lista).getAllByRole('listitem', { name: /^PED-/ })).toHaveLength(2);
    expect(api.urlsPedidas(RUTA).at(-1)?.searchParams.get('cursor')).toBe('CURSOR-1');
    expect(screen.queryByRole('button', { name: 'Cargar más pedidos' })).not.toBeInTheDocument();
  });

  it('se actualiza sola: un pedido nuevo aparece sin tocar nada', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = simularApi({ sesion: comoOperador });
    await abrirPedidos();
    const nuevo = pedidoOperacion({
      id: '33333333-3333-4333-8333-000000000099',
      codigoCorto: 'PED-XY9ZW',
      nombreCliente: 'Recién llegado',
    });
    api.cambiar({
      sesion: comoOperador,
      rutas: {
        [`GET ${RUTA}`]: (_cuerpo, url) => ({
          estado: 200,
          cuerpo: filtrarPedidos([nuevo, ...pedidosOperacionDePrueba], url),
        }),
      },
    });

    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(await screen.findByRole('listitem', { name: 'PED-XY9ZW' })).toBeInTheDocument();
  });

  it('si una actualización falla, conserva la lista y avisa que puede estar vieja', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = simularApi({ sesion: comoOperador });
    await abrirPedidos();
    api.cambiar({
      sesion: comoOperador,
      rutas: {
        [`GET ${RUTA}`]: {
          estado: 400,
          cuerpo: { error: { codigo: 'VALIDACION', mensaje: 'Algo raro.' } },
        },
      },
    });

    await act(() => vi.advanceTimersByTimeAsync(10_000));

    expect(await screen.findByText(/No se pudo actualizar la lista/)).toBeInTheDocument();
    expect(tarjeta('PED-AB2CD')).toBeInTheDocument();
  });
});
