/**
 * Una API FALSA para las pruebas de componentes: reemplaza `fetch` y responde
 * según la URL, como un actor de doblaje que lee el guion de la API real.
 * Los datos cumplen los mismos esquemas de shared que la API verdadera.
 */
import type {
  MenuPublico,
  PedidoCreado,
  PedidoPublico,
  PerfilRestaurante,
} from '@restaurante/shared';
import { vi } from 'vitest';

export const perfilDePrueba: PerfilRestaurante = {
  nombreComercial: 'Fonda de Prueba',
  eslogan: 'Sabor de prueba',
  telefonoWhatsapp: '573001112233',
  direccionTexto: 'Carrera 1 # 2-3',
  urlGoogleMaps: 'https://maps.example.com/fonda',
  colorPrimarioHex: '#0F766E',
  colorAcentoHex: '#111827',
  monedaCodigo: 'COP',
  zonaHoraria: 'America/Bogota',
  formatoRegional: 'es-CO',
  horarios: [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
    diaSemana,
    horaApertura: '10:00',
    horaCierre: '20:00',
    cerrado: diaSemana === 1,
  })),
  abiertoAhora: true,
};

const picante = { nombre: 'Picante', slug: 'picante' };
const vegetariano = { nombre: 'Vegetariano', slug: 'vegetariano' };

export const menuDePrueba: MenuPublico = {
  etiquetas: [picante, vegetariano],
  categorias: [
    {
      id: 1,
      nombre: 'Entradas',
      platos: [
        plato('Arepa con queso', '8000.00', true, [vegetariano]),
        plato('Chorizo picante', '12000.00', false, [picante]),
      ],
    },
    {
      id: 2,
      nombre: 'Postres',
      platos: [plato('Flan de coco', '6500.00', true, [vegetariano])],
    },
  ],
};

function plato(
  nombre: string,
  precio: string,
  disponible: boolean,
  etiquetas: MenuPublico['etiquetas'],
): MenuPublico['categorias'][number]['platos'][number] {
  return {
    id: crypto.randomUUID(),
    nombre,
    descripcion: null,
    precio,
    imagenUrl: null,
    disponible,
    etiquetas,
  };
}

/** Filtra igual que el servidor: solo platos con la etiqueta; sin categorías vacías. */
function filtrarMenu(menu: MenuPublico, slug: string | null): MenuPublico {
  if (!slug) return menu;
  const categorias = menu.categorias
    .map((c) => ({
      ...c,
      platos: c.platos.filter((p) => p.etiquetas.some((e) => e.slug === slug)),
    }))
    .filter((c) => c.platos.length > 0);
  return { ...menu, categorias };
}

export const pedidoCreadoDePrueba: PedidoCreado = {
  codigoCorto: 'PED-7K3QX',
  total: '16000.00',
  whatsappUrl: 'https://wa.me/573001112233?text=Pedido%20PED-7K3QX',
};

export const pedidoPublicoDePrueba: PedidoPublico = {
  codigoCorto: 'PED-7K3QX',
  estado: 'EN_PROCESO',
  items: [
    { nombre: 'Arepa con queso', cantidad: 2, subtotal: '16000.00' },
    { nombre: 'Flan de coco', cantidad: 1, subtotal: '6500.00' },
  ],
  total: '22500.00',
  tipoEntrega: 'DOMICILIO',
  creadoEn: '2026-12-01T17:05:00.000Z', // 12:05 p. m. en Bogotá
};

function urlDe(entrada: RequestInfo | URL): URL {
  const texto =
    typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  return new URL(texto, 'http://localhost');
}

type Respuesta = { estado: number; cuerpo: unknown } | 'pendiente';

export interface OpcionesApi {
  perfil?: Respuesta;
  menu?: Respuesta;
  /** POST /api/v1/pedidos */
  crearPedido?: Respuesta;
  /** GET /api/v1/pedidos/:codigo */
  pedido?: Respuesta;
}

/**
 * Instala la API falsa. Devuelve el mock de fetch (para revisar qué se pidió)
 * y `cambiar` (para cambiar las respuestas a mitad de una prueba).
 */
export function simularApi(opciones: OpcionesApi = {}) {
  let actuales = opciones;

  const responder = (respuesta: Respuesta): Promise<Response> =>
    respuesta === 'pendiente'
      ? new Promise<Response>(() => {}) // nunca responde: servidor dormido
      : Promise.resolve(
          new Response(JSON.stringify(respuesta.cuerpo), {
            status: respuesta.estado,
            headers: { 'Content-Type': 'application/json' },
          }),
        );

  const fetchFalso = vi.fn((entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = urlDe(entrada);
    if (url.pathname === '/api/v1/restaurante') {
      return responder(actuales.perfil ?? { estado: 200, cuerpo: perfilDePrueba });
    }
    if (url.pathname === '/api/v1/catalogo') {
      return responder(
        actuales.menu ?? {
          estado: 200,
          cuerpo: filtrarMenu(menuDePrueba, url.searchParams.get('etiqueta')),
        },
      );
    }
    if (url.pathname === '/api/v1/pedidos' && init?.method === 'POST') {
      return responder(actuales.crearPedido ?? { estado: 201, cuerpo: pedidoCreadoDePrueba });
    }
    if (url.pathname.startsWith('/api/v1/pedidos/')) {
      return responder(actuales.pedido ?? { estado: 200, cuerpo: pedidoPublicoDePrueba });
    }
    return responder({
      estado: 404,
      cuerpo: { error: { codigo: 'RUTA_NO_ENCONTRADA', mensaje: '' } },
    });
  });

  vi.stubGlobal('fetch', fetchFalso);
  return {
    fetchFalso,
    /** Cuerpos (ya parseados) de cada POST /api/v1/pedidos, en orden. */
    pedidosEnviados: () =>
      fetchFalso.mock.calls
        .filter(([, init]) => init?.method === 'POST')
        .map(([, init]) => JSON.parse(init?.body as string) as unknown),
    /** Rutas pedidas (sin dominio ni parámetros), en orden. */
    rutasPedidas: () => fetchFalso.mock.calls.map(([entrada]) => urlDe(entrada).pathname),
    cambiar: (nuevas: OpcionesApi) => {
      actuales = nuevas;
    },
  };
}
