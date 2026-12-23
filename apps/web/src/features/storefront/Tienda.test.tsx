/**
 * Pruebas de COMPONENTES: la tienda completa, usada como la usaría una persona.
 * Se busca por lo que se VE ("el botón Picante", "el texto Agotado"), nunca por
 * clases CSS o estructura interna: si se rediseña la página sin cambiar lo que
 * el usuario percibe, estas pruebas siguen pasando.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { perfilDePrueba, simularApi } from '../../shared/pruebas/api-simulada';
import { renderizarConProveedores } from '../../shared/pruebas/renderizar';
import { Tienda } from './Tienda';

/** Intl usa espacios especiales en los precios; se normalizan para buscarlos. */
const textoNormalizado = (esperado: string) => (contenido: string) =>
  contenido.replace(/\s/g, ' ') === esperado;

describe('Tienda', () => {
  it('muestra esqueletos (no una pantalla en blanco) mientras la API no responde', () => {
    simularApi({ perfil: 'pendiente', menu: 'pendiente' });

    renderizarConProveedores(<Tienda />);

    expect(screen.getByText('Cargando el menú…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Horarios' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('si el servidor tarda, avisa ANTES de los horarios (visible en el celular sin scroll)', () => {
    vi.useFakeTimers();
    simularApi({ perfil: 'pendiente', menu: 'pendiente' });

    renderizarConProveedores(<Tienda />);
    expect(screen.queryByText(/Estamos preparando todo/)).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    const aviso = screen.getByText(/Estamos preparando todo/);
    const horarios = screen.getByRole('heading', { name: 'Horarios' });
    // DOCUMENT_POSITION_FOLLOWING: "horarios" aparece DESPUÉS del aviso en la página
    expect(aviso.compareDocumentPosition(horarios) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    vi.useRealTimers();
  });

  it('muestra los datos del restaurante que llegan de la API', async () => {
    simularApi();

    renderizarConProveedores(<Tienda />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Fonda de Prueba' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Abierto ahora')).toBeInTheDocument();
    expect(screen.getByText('Carrera 1 # 2-3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute(
      'href',
      'https://maps.example.com/fonda',
    );
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
      'href',
      'https://wa.me/573001112233',
    );
  });

  it('muestra "Cerrado ahora" cuando el servidor dice que está cerrado', async () => {
    simularApi({ perfil: { estado: 200, cuerpo: { ...perfilDePrueba, abiertoAhora: false } } });

    renderizarConProveedores(<Tienda />);

    expect(await screen.findByText('Cerrado ahora')).toBeInTheDocument();
  });

  it('aplica los colores del restaurante y los guarda para la próxima visita', async () => {
    simularApi();

    renderizarConProveedores(<Tienda />);

    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--tema-primario')).toBe('#0F766E'),
    );
    expect(document.title).toBe('Fonda de Prueba');
    expect(localStorage.getItem('restaurante.tema.v1')).toContain('#0F766E');
  });
});

describe('Menú', () => {
  it('lista los platos por categoría con el precio en el formato del restaurante', async () => {
    simularApi();

    renderizarConProveedores(<Tienda />);

    const entradas = await screen.findByRole('region', { name: 'Entradas' });
    expect(within(entradas).getByRole('heading', { name: 'Arepa con queso' })).toBeInTheDocument();
    expect(within(entradas).getByText(textoNormalizado('$ 8.000'))).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Postres' })).toBeInTheDocument();
  });

  it('marca como "Agotado" solo el plato no disponible', async () => {
    simularApi();

    renderizarConProveedores(<Tienda />);

    const agotado = await screen.findByText('Agotado');
    // La insignia pertenece a la tarjeta del chorizo, y es la única
    expect(agotado.closest('article')).toHaveTextContent('Chorizo picante');
    expect(screen.getAllByText('Agotado')).toHaveLength(1);
  });

  it('un plato agotado se apaga sin perder contraste: solo la imagen, nunca el texto', async () => {
    // Auditoría en producción (axe): con la tarjeta entera semitransparente,
    // "Agotado" y la descripción quedaban por debajo del contraste WCAG AA
    simularApi();
    renderizarConProveedores(<Tienda />);

    const tarjeta = (await screen.findByText('Agotado')).closest('article')!;
    const semitransparentes = [tarjeta, ...tarjeta.querySelectorAll('*')].filter((elemento) =>
      /(^|\s)opacity-/.test(elemento.getAttribute('class') ?? ''),
    );

    // Solo la imagen (o la inicial que la reemplaza), que es decorativa
    expect(semitransparentes).toHaveLength(1);
    expect(semitransparentes[0]).not.toHaveTextContent(/[a-z]{2,}/i);
    expect(semitransparentes[0]).not.toContainElement(screen.getByText('Agotado'));
  });

  it('filtra por etiqueta al tocar un botón y lo marca como presionado', async () => {
    const usuario = userEvent.setup();
    const { fetchFalso } = simularApi();
    renderizarConProveedores(<Tienda />);
    const botonPicante = await screen.findByRole('button', { name: 'Picante' });
    expect(botonPicante).toHaveAttribute('aria-pressed', 'false');

    await usuario.click(botonPicante);

    expect(botonPicante).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Arepa con queso' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { name: 'Chorizo picante' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Postres' })).not.toBeInTheDocument();
    // El filtro lo aplica el SERVIDOR: la web pidió la URL con ?etiqueta=
    expect(fetchFalso).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/catalogo?etiqueta=picante'),
      expect.anything(),
    );
  });

  it('vuelve al menú completo con "Todos"', async () => {
    const usuario = userEvent.setup();
    simularApi();
    renderizarConProveedores(<Tienda />);
    await usuario.click(await screen.findByRole('button', { name: 'Picante' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Postres' })).toBeNull());

    await usuario.click(screen.getByRole('button', { name: 'Todos' }));

    expect(await screen.findByRole('region', { name: 'Postres' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Errores', () => {
  it('muestra un mensaje amable y se recupera con "Reintentar"', async () => {
    const usuario = userEvent.setup();
    const api = simularApi({
      perfil: {
        estado: 503,
        cuerpo: { error: { codigo: 'RESTAURANTE_NO_CONFIGURADO', mensaje: 'detalle técnico' } },
      },
    });
    renderizarConProveedores(<Tienda />);

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('Este sitio todavía se está configurando');
    expect(alerta).not.toHaveTextContent('detalle técnico');

    // El dueño termina la configuración y el visitante pulsa Reintentar
    api.cambiar({});
    await usuario.click(within(alerta).getByRole('button', { name: 'Reintentar' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Fonda de Prueba' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('si solo falla el menú, el resto de la página sigue funcionando', async () => {
    simularApi({
      menu: { estado: 400, cuerpo: { error: { codigo: 'VALIDACION', mensaje: 'x' } } },
    });

    renderizarConProveedores(<Tienda />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Algo salió mal');
    expect(screen.getByRole('heading', { level: 1, name: 'Fonda de Prueba' })).toBeInTheDocument();
  });
});
