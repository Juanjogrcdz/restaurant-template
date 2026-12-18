/**
 * Una API FALSA para las pruebas de componentes: reemplaza `fetch` y responde
 * según la URL, como un actor de doblaje que lee el guion de la API real.
 * Los datos cumplen los mismos esquemas de shared que la API verdadera.
 */
import type {
  CatalogoAdmin,
  MenuPublico,
  PedidoCreado,
  PedidoOperacion,
  PedidoPublico,
  PerfilRestaurante,
  Sesion,
  UsuarioPanel,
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

// ─── Panel ──────────────────────────────────────────────────────────────────

export const sesionAdminDePrueba: Sesion = {
  email: 'duena@fonda.test',
  rol: 'ADMIN',
  // Medianoche en Bogotá, en un futuro lejano: el temporizador de vencimiento
  // del panel usa el reloj REAL y no debe dispararse durante las pruebas
  venceEn: '2099-12-16T05:00:00.000Z',
};

export const sesionOperadorDePrueba: Sesion = {
  ...sesionAdminDePrueba,
  email: 'cocina@fonda.test',
  rol: 'OPERADOR',
};

/** El equipo del panel (slice #12): la dueña (la sesión de prueba), cocina y alguien que ya no está. */
export const ID_DUENA = '0b5f0c3e-0000-4000-8000-000000000001';
export const ID_COCINA = '0b5f0c3e-0000-4000-8000-000000000002';
export const ID_ANTIGUO = '0b5f0c3e-0000-4000-8000-000000000003';
export const equipoDePrueba: UsuarioPanel[] = [
  {
    id: ID_DUENA,
    email: 'duena@fonda.test',
    rol: 'ADMIN',
    activo: true,
    creadoEn: '2026-01-02T15:00:00.000Z',
  },
  {
    id: ID_COCINA,
    email: 'cocina@fonda.test',
    rol: 'OPERADOR',
    activo: true,
    creadoEn: '2026-02-03T15:00:00.000Z',
  },
  {
    id: ID_ANTIGUO,
    email: 'antiguo@fonda.test',
    rol: 'OPERADOR',
    activo: false,
    creadoEn: '2026-03-04T15:00:00.000Z',
  },
];

export const sinSesion = {
  estado: 401,
  cuerpo: { error: { codigo: 'SIN_SESION', mensaje: 'Inicia sesión para continuar.' } },
};

export const ID_ENTRADAS = 1;
export const ID_POSTRES = 2;
export const ID_BEBIDAS = 3;
export const ID_AREPA = '11111111-1111-4111-8111-111111111111';
export const ID_FLAN = '22222222-2222-4222-8222-222222222222';

export const catalogoAdminDePrueba: CatalogoAdmin = {
  etiquetas: [
    { nombre: 'Picante', slug: 'picante' },
    { nombre: 'Vegetariano', slug: 'vegetariano' },
  ],
  categorias: [
    {
      id: ID_ENTRADAS,
      nombre: 'Entradas',
      ordenVisual: 0,
      activa: true,
      platos: [
        {
          id: ID_AREPA,
          categoriaId: ID_ENTRADAS,
          nombre: 'Arepa con queso',
          descripcion: null,
          precio: '8000.00',
          imagenUrl: null,
          disponible: true,
          etiquetas: ['vegetariano'],
        },
      ],
    },
    {
      id: ID_POSTRES,
      nombre: 'Postres',
      ordenVisual: 1,
      activa: true,
      platos: [
        {
          id: ID_FLAN,
          categoriaId: ID_POSTRES,
          nombre: 'Flan de coco',
          descripcion: 'Casero',
          precio: '6500.00',
          imagenUrl: null,
          disponible: false,
          etiquetas: [],
        },
      ],
    },
    { id: ID_BEBIDAS, nombre: 'Bebidas', ordenVisual: 2, activa: false, platos: [] },
  ],
};

/** Pedidos de la vista de operación (slice #9), del más nuevo al más antiguo. */
export const ID_PEDIDO_PENDIENTE = '33333333-3333-4333-8333-000000000001';
export const ID_PEDIDO_EN_PROCESO = '33333333-3333-4333-8333-000000000002';
export const ID_PEDIDO_ENTREGADO = '33333333-3333-4333-8333-000000000003';
export const ID_PEDIDO_CANCELADO = '33333333-3333-4333-8333-000000000004';

export function pedidoOperacion(cambios: Partial<PedidoOperacion> = {}): PedidoOperacion {
  return {
    id: ID_PEDIDO_PENDIENTE,
    codigoCorto: 'PED-AB2CD',
    estado: 'PENDIENTE_PAGO',
    nombreCliente: 'María Pérez',
    telefonoContacto: '+57 300 111 2233',
    tipoEntrega: 'DOMICILIO',
    direccionEntrega: 'Calle 10 # 20-30, apto 401',
    notasGenerales: 'Timbre dañado, llamar al llegar',
    items: [
      {
        nombre: 'Arepa con queso',
        cantidad: 2,
        precioUnitario: '8000.00',
        subtotal: '16000.00',
        notas: 'Sin sal',
      },
    ],
    total: '16000.00',
    creadoEn: '2026-12-01T17:05:00.000Z', // 12:05 p. m. en Bogotá
    actualizadoEn: '2026-12-01T17:05:00.000Z',
    ...cambios,
  };
}

export const pedidosOperacionDePrueba: PedidoOperacion[] = [
  pedidoOperacion(),
  pedidoOperacion({
    id: ID_PEDIDO_EN_PROCESO,
    codigoCorto: 'PED-EF3GH',
    estado: 'EN_PROCESO',
    nombreCliente: 'Juan Gómez',
    tipoEntrega: 'RECOGER',
    direccionEntrega: null,
    notasGenerales: null,
    creadoEn: '2026-12-01T16:50:00.000Z',
  }),
  pedidoOperacion({
    id: ID_PEDIDO_ENTREGADO,
    codigoCorto: 'PED-JK4MN',
    estado: 'ENTREGADO',
    nombreCliente: 'Ana Ruiz',
    creadoEn: '2026-12-01T15:00:00.000Z',
  }),
  pedidoOperacion({
    id: ID_PEDIDO_CANCELADO,
    codigoCorto: 'PED-PQ5RS',
    estado: 'CANCELADO',
    nombreCliente: 'Luis Díaz',
    creadoEn: '2026-12-01T14:00:00.000Z',
  }),
];

/** Filtra como el servidor (estado y búsqueda simple), en una sola página. */
export function filtrarPedidos(pedidos: PedidoOperacion[], url: URL) {
  const estados = url.searchParams.get('estado')?.split(',') ?? [];
  const q = url.searchParams.get('q')?.toLowerCase();
  return {
    pedidos: pedidos.filter(
      (p) =>
        (estados.length === 0 || estados.includes(p.estado)) &&
        (!q || `${p.codigoCorto} ${p.nombreCliente}`.toLowerCase().includes(q)),
    ),
    siguienteCursor: null,
  };
}

/** Una petición tal como la recibió la API falsa. */
export interface PeticionRegistrada {
  metodo: string;
  ruta: string;
  cuerpo: unknown;
}

export interface OpcionesApi {
  perfil?: Respuesta;
  menu?: Respuesta;
  /** POST /api/v1/pedidos */
  crearPedido?: Respuesta;
  /** GET /api/v1/pedidos/:codigo */
  pedido?: Respuesta;
  /** GET /api/v1/auth/sesion (por defecto: 401, nadie ha iniciado sesión) */
  sesion?: Respuesta;
  /**
   * Respuestas a medida por "MÉTODO /ruta" (ej. "PATCH /api/v1/admin/platos/x/disponibilidad").
   * Tienen prioridad sobre todo lo demás. Puede ser una función del cuerpo enviado
   * (y de la URL, para leer sus parámetros).
   */
  rutas?: Record<string, Respuesta | ((cuerpo: unknown, url: URL) => Respuesta)>;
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
          // Un 204 ("sin contenido") no puede llevar cuerpo
          new Response(respuesta.estado === 204 ? null : JSON.stringify(respuesta.cuerpo), {
            status: respuesta.estado,
            headers: { 'Content-Type': 'application/json' },
          }),
        );

  const fetchFalso = vi.fn((entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = urlDe(entrada);
    const metodo = init?.method ?? 'GET';
    const cuerpo = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    const aMedida = actuales.rutas?.[`${metodo} ${url.pathname}`];
    if (aMedida) return responder(typeof aMedida === 'function' ? aMedida(cuerpo, url) : aMedida);
    if (url.pathname === '/api/v1/auth/sesion') return responder(actuales.sesion ?? sinSesion);
    if (url.pathname === '/api/v1/admin/usuarios' && metodo === 'GET') {
      return responder({ estado: 200, cuerpo: equipoDePrueba });
    }
    if (url.pathname === '/api/v1/admin/pedidos' && metodo === 'GET') {
      return responder({ estado: 200, cuerpo: filtrarPedidos(pedidosOperacionDePrueba, url) });
    }
    if (url.pathname === '/api/v1/admin/catalogo') {
      return responder({ estado: 200, cuerpo: catalogoAdminDePrueba });
    }
    if (url.pathname === '/api/v1/auth/logout' || url.pathname === '/api/v1/auth/logout/todos') {
      return responder({ estado: 204, cuerpo: null });
    }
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
    /** Todas las peticiones que NO son GET (lo que la web intentó cambiar), en orden. */
    cambiosEnviados: (): PeticionRegistrada[] =>
      fetchFalso.mock.calls
        .filter(([, init]) => (init?.method ?? 'GET') !== 'GET')
        .map(([entrada, init]) => ({
          metodo: init?.method ?? 'GET',
          ruta: urlDe(entrada).pathname,
          cuerpo: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
        })),
    /** URLs completas pedidas (con parámetros) a una ruta, en orden. */
    urlsPedidas: (ruta: string): URL[] =>
      fetchFalso.mock.calls.map(([entrada]) => urlDe(entrada)).filter((u) => u.pathname === ruta),
    /** Rutas pedidas (sin dominio ni parámetros), en orden. */
    rutasPedidas: () => fetchFalso.mock.calls.map(([entrada]) => urlDe(entrada).pathname),
    cambiar: (nuevas: OpcionesApi) => {
      actuales = nuevas;
    },
  };
}
