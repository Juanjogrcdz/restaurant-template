import { pedidoCreadoSchema, perfilRestauranteSchema } from '@restaurante/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorDeApi, esReintentable, pedirApi } from './cliente';

const perfilValido = {
  nombreComercial: 'La Fonda',
  eslogan: null,
  telefonoWhatsapp: '573001234567',
  direccionTexto: 'Calle 1 # 2-3',
  urlGoogleMaps: null,
  colorPrimarioHex: '#EA580C',
  colorAcentoHex: '#1E293B',
  monedaCodigo: 'COP',
  zonaHoraria: 'America/Bogota',
  formatoRegional: 'es-CO',
  horarios: [],
  abiertoAhora: true,
};

/** Reemplaza fetch del navegador por uno que devuelve lo que la prueba necesita. */
function simularFetch(implementacion: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(implementacion));
}

const json = (cuerpo: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(cuerpo), { status }));

/** Ejecuta la petición y devuelve el ErrorDeApi que lanzó. */
async function errorDe(promesa: Promise<unknown>): Promise<ErrorDeApi> {
  const error: unknown = await promesa.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ErrorDeApi);
  return error as ErrorDeApi;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('pedirApi', () => {
  it('devuelve los datos cuando la respuesta cumple el esquema', async () => {
    simularFetch(() => json(perfilValido));

    const perfil = await pedirApi('/api/v1/restaurante', perfilRestauranteSchema);

    expect(perfil.nombreComercial).toBe('La Fonda');
  });

  it('rechaza con RESPUESTA_INVALIDA si la API rompe el contrato', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // La API "olvidó" un campo obligatorio
    const { nombreComercial: _omitido, ...sinNombre } = perfilValido;
    simularFetch(() => json(sinNombre));

    const error = await errorDe(pedirApi('/api/v1/restaurante', perfilRestauranteSchema));

    expect(error.codigo).toBe('RESPUESTA_INVALIDA');
  });

  it('conserva el código y el mensaje de un error de la API', async () => {
    simularFetch(() =>
      json({ error: { codigo: 'RESTAURANTE_NO_CONFIGURADO', mensaje: 'Falta configurar' } }, 503),
    );

    const error = await errorDe(pedirApi('/api/v1/restaurante', perfilRestauranteSchema));

    expect(error).toMatchObject({ estado: 503, codigo: 'RESTAURANTE_NO_CONFIGURADO' });
    expect(error.message).toBe('Falta configurar');
  });

  it('conserva los detalles del error (p. ej. qué platos se agotaron)', async () => {
    simularFetch(() =>
      json(
        { error: { codigo: 'PLATO_AGOTADO', mensaje: 'Agotado', detalles: { platoIds: ['p1'] } } },
        409,
      ),
    );

    const error = await errorDe(pedirApi('/api/v1/pedidos', pedidoCreadoSchema));

    expect(error.detalles).toEqual({ platoIds: ['p1'] });
  });

  it('con cuerpo hace POST y lo envía como JSON', async () => {
    const respuesta = {
      codigoCorto: 'PED-7K3QX',
      total: '8000.00',
      whatsappUrl: 'https://wa.me/573001234567?text=hola',
    };
    simularFetch(() => json(respuesta, 201));

    const datos = await pedirApi('/api/v1/pedidos', pedidoCreadoSchema, {
      metodo: 'POST',
      cuerpo: { nombreCliente: 'Ana' },
    });

    expect(datos).toEqual(respuesta);
    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(init).toMatchObject({
      method: 'POST',
      body: '{"nombreCliente":"Ana"}',
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it('sin cuerpo hace GET sin Content-Type', async () => {
    simularFetch(() => json(perfilValido));

    await pedirApi('/api/v1/restaurante', perfilRestauranteSchema);

    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.headers).not.toHaveProperty('Content-Type');
  });

  it('usa ERROR_DESCONOCIDO si el error no viene en el formato de la API', async () => {
    simularFetch(() => Promise.resolve(new Response('<html>Bad Gateway</html>', { status: 502 })));

    const error = await errorDe(pedirApi('/api/v1/restaurante', perfilRestauranteSchema));

    expect(error).toMatchObject({ estado: 502, codigo: 'ERROR_DESCONOCIDO' });
  });

  it('usa SIN_CONEXION (estado null) si la petición ni siquiera llega', async () => {
    simularFetch(() => Promise.reject(new TypeError('Failed to fetch')));

    const error = await errorDe(pedirApi('/api/v1/restaurante', perfilRestauranteSchema));

    expect(error).toMatchObject({ estado: null, codigo: 'SIN_CONEXION' });
  });
});

describe('esReintentable', () => {
  it.each([
    ['sin conexión (servidor dormido)', new ErrorDeApi(null, 'SIN_CONEXION', ''), true],
    ['502 del proxy durante el cold start', new ErrorDeApi(502, 'ERROR_DESCONOCIDO', ''), true],
    ['500 interno', new ErrorDeApi(500, 'ERROR_INTERNO', ''), true],
    ['400 de validación', new ErrorDeApi(400, 'VALIDACION', ''), false],
    ['404', new ErrorDeApi(404, 'RUTA_NO_ENCONTRADA', ''), false],
    ['restaurante sin configurar', new ErrorDeApi(503, 'RESTAURANTE_NO_CONFIGURADO', ''), false],
    ['un error que no es de la API', new Error('bug'), false],
  ])('%s → %s', (_caso, error, esperado) => {
    expect(esReintentable(error)).toBe(esperado);
  });
});
