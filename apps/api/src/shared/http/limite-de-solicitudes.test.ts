/**
 * Pruebas del LÍMITE DE SOLICITUDES (ESPECIFICACION §5.1): por IP para el
 * público y por persona en el panel (ADR-22).
 *
 * Cada construirApp() tiene sus propios contadores (en memoria), así que las
 * pruebas no se afectan entre sí. Se usan peticiones inválidas a propósito
 * (cuerpo vacío, código inexistente): el límite cuenta TODAS las solicitudes,
 * válidas o no, y así no se crean pedidos reales.
 */
import { errorApiSchema } from '@restaurante/shared';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { construirApp } from '../../app';
import { env } from '../config/env';
import { cerrarConexion, db } from '../db/cliente';
import { type Credenciales, crearUsuarioDePrueba, iniciarSesion } from '../pruebas/sesiones';
import { enTransaccionDesechable } from '../pruebas/transaccion-desechable';

let app: FastifyInstance;

beforeEach(async () => {
  app = await construirApp({ db });
});

afterEach(async () => {
  await app.close();
});

afterAll(async () => {
  await cerrarConexion();
});

/** Envía `veces` peticiones iguales y devuelve los códigos HTTP. */
async function repetir(veces: number, opciones: InjectOptions): Promise<number[]> {
  const estados: number[] = [];
  for (let i = 0; i < veces; i++) estados.push((await app.inject(opciones)).statusCode);
  return estados;
}

const CREAR_PEDIDO: InjectOptions = { method: 'POST', url: '/api/v1/pedidos', payload: {} };

describe('límite de solicitudes', () => {
  it(`crear pedido: ${env.LIMITE_CREAR_PEDIDO_POR_MINUTO} por minuto; el siguiente recibe 429`, async () => {
    const estados = await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO + 1, CREAR_PEDIDO);

    expect(estados.slice(0, -1).every((estado) => estado === 400)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });

  it('el 429 usa el formato estándar de errores y dice cuándo reintentar', async () => {
    await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO, CREAR_PEDIDO);

    const respuesta = await app.inject({
      ...CREAR_PEDIDO,
      headers: { origin: 'http://localhost:5173' },
    });

    expect(respuesta.statusCode).toBe(429);
    const { error } = errorApiSchema.parse(respuesta.json());
    expect(error.codigo).toBe('DEMASIADAS_SOLICITUDES');
    expect(error.mensaje).toMatch(/Intenta de nuevo en \d+ segundos/);
    expect(Number(respuesta.headers['retry-after'])).toBeGreaterThan(0);
    // Con CORS: el navegador puede LEER el 429 (si no, vería "sin conexión")
    expect(respuesta.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('cuenta por IP: otra persona no paga por el abuso de una', async () => {
    await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO + 1, {
      ...CREAR_PEDIDO,
      remoteAddress: '203.0.113.1',
    });

    const otra = await app.inject({ ...CREAR_PEDIDO, remoteAddress: '203.0.113.2' });

    expect(otra.statusCode).toBe(400); // no 429
  });

  it(`consultar pedido: ${env.LIMITE_CONSULTAR_PEDIDO_POR_MINUTO} por minuto`, async () => {
    const estados = await repetir(env.LIMITE_CONSULTAR_PEDIDO_POR_MINUTO + 1, {
      method: 'GET',
      url: '/api/v1/pedidos/PED-ZZZZZ',
    });

    expect(estados.slice(0, -1).every((estado) => estado === 404)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });

  it(`resto de rutas públicas: ${env.LIMITE_GENERAL_POR_MINUTO} por minuto`, async () => {
    const estados = await repetir(env.LIMITE_GENERAL_POR_MINUTO + 1, {
      method: 'GET',
      url: '/api/v1/restaurante',
    });

    expect(estados.slice(0, -1).every((estado) => estado === 200)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });

  it('los límites de cada ruta son independientes', async () => {
    await repetir(env.LIMITE_CREAR_PEDIDO_POR_MINUTO + 1, CREAR_PEDIDO);

    const menu = await app.inject({ method: 'GET', url: '/api/v1/catalogo' });

    expect(menu.statusCode).toBe(200);
  });

  it('la ruta de salud nunca se limita (la plataforma la consulta seguido)', async () => {
    const estados = await repetir(env.LIMITE_GENERAL_POR_MINUTO + 5, {
      method: 'GET',
      url: '/api/v1/salud',
    });

    expect(estados.every((estado) => estado === 200)).toBe(true);
  });
});

describe('IP detrás de un proxy (TRUST_PROXY)', () => {
  const desde = (ip: string): InjectOptions => ({
    ...CREAR_PEDIDO,
    remoteAddress: '10.0.0.1', // el proxy: siempre la misma IP
    headers: { 'x-forwarded-for': ip },
  });

  it('sin confiar en el proxy, inventar X-Forwarded-For NO salta el límite', async () => {
    // Un atacante cambia el encabezado en cada petición para parecer otra persona
    const estados: number[] = [];
    for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
      estados.push((await app.inject(desde(`198.51.100.${i}`))).statusCode);
    }

    expect(estados.at(-1)).toBe(429);
  });

  it('confiando en NUESTRO proxy, cada visitante real tiene su propio contador', async () => {
    const conProxy = await construirApp({ db, confiarEnProxy: 'uniquelocal' });
    try {
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        await conProxy.inject(desde('198.51.100.1'));
      }

      const bloqueado = await conProxy.inject(desde('198.51.100.1'));
      const otroVisitante = await conProxy.inject(desde('198.51.100.2'));

      expect(bloqueado.statusCode).toBe(429);
      expect(otroVisitante.statusCode).toBe(400);
    } finally {
      await conProxy.close();
    }
  });

  it('inventar la PRIMERA IP de la cadena no salta el límite (auditoría Día 8)', async () => {
    // El atacante envía "X-Forwarded-For: <inventada>" y nuestro proxy AGREGA
    // al final la IP real desde la que le llegó la petición (198.51.100.77)
    const conProxy = await construirApp({ db, confiarEnProxy: 'uniquelocal' });
    try {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        const respuesta = await conProxy.inject(desde(`203.0.113.${i}, 198.51.100.77`));
        estados.push(respuesta.statusCode);
      }

      expect(estados.at(-1)).toBe(429);
    } finally {
      await conProxy.close();
    }
  });

  it('quien le habla DIRECTO a la API (sin pasar por el proxy) no puede inventar su IP', async () => {
    const conProxy = await construirApp({ db, confiarEnProxy: 'uniquelocal' });
    try {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        const respuesta = await conProxy.inject({
          ...CREAR_PEDIDO,
          remoteAddress: '203.0.113.200', // IP pública: no es nuestro proxy
          headers: { 'x-forwarded-for': `198.51.100.${i}` },
        });
        estados.push(respuesta.statusCode);
      }

      expect(estados.at(-1)).toBe(429);
    } finally {
      await conProxy.close();
    }
  });
});

// ─── Detrás de Vercel: proxy con secreto (ADR-23) ───────────────────────────

describe('IP detrás de Vercel (proxy con secreto)', () => {
  const SECRETO = 'pulsera-de-prueba-con-mas-de-32-caracteres';
  const IP_DE_VERCEL = '76.76.21.21'; // todas las peticiones llegan desde aquí

  /** Lo que recibe la API: Render (10.0.0.1) conecta; Vercel agregó sus datos. */
  const visitante = (ip: string, pulsera: string | null = SECRETO): InjectOptions => ({
    ...CREAR_PEDIDO,
    remoteAddress: '10.0.0.1',
    headers: {
      'x-forwarded-for': `${ip}, ${IP_DE_VERCEL}`,
      'x-vercel-forwarded-for': ip,
      ...(pulsera !== null && { 'x-proxy-secreto': pulsera }),
    },
  });

  async function conVercel(
    secreto: string,
    prueba: (vercel: FastifyInstance) => Promise<void>,
    extra: Partial<Parameters<typeof construirApp>[0]> = {},
  ) {
    const vercel = await construirApp({
      db,
      confiarEnProxy: 'uniquelocal',
      proxyConSecreto: { secreto, encabezadoIp: 'x-vercel-forwarded-for' },
      ...extra,
    });
    try {
      await prueba(vercel);
    } finally {
      await vercel.close();
    }
  }

  it('con la pulsera auténtica, cada visitante tiene su propio contador', async () => {
    await conVercel(SECRETO, async (vercel) => {
      await repetirEn(vercel, env.LIMITE_CREAR_PEDIDO_POR_MINUTO, visitante('198.51.100.1'));

      expect((await vercel.inject(visitante('198.51.100.1'))).statusCode).toBe(429);
      expect((await vercel.inject(visitante('198.51.100.2'))).statusCode).toBe(400);
    });
  });

  it.each([
    ['sin pulsera', null],
    ['con una pulsera inventada', 'pulsera-falsa-con-mas-de-32-caracteres-xx'],
    ['con la pulsera casi igual', `${SECRETO.slice(0, -1)}X`],
  ])('%s, la IP que dice el encabezado NO cuenta (se ve la de Vercel)', async (_caso, pulsera) => {
    await conVercel(SECRETO, async (vercel) => {
      // Un atacante que llama directo a la API inventa una IP en cada intento
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        estados.push((await vercel.inject(visitante(`203.0.113.${i}`, pulsera))).statusCode);
      }
      expect(estados.at(-1)).toBe(429);
    });
  });

  it('sin secreto configurado (local, Docker), nadie puede usar la pulsera', async () => {
    await conVercel('', async (vercel) => {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        estados.push((await vercel.inject(visitante(`203.0.113.${i}`, ''))).statusCode);
      }
      expect(estados.at(-1)).toBe(429);
    });
  });

  it('con pulsera auténtica pero un valor que no es una IP, se ignora', async () => {
    await conVercel(SECRETO, async (vercel) => {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_CREAR_PEDIDO_POR_MINUTO; i++) {
        estados.push((await vercel.inject(visitante(`no-es-ip-${i}`))).statusCode);
      }
      expect(estados.at(-1)).toBe(429);
    });
  });

  it('el log registra la IP real del visitante y nunca la pulsera', async () => {
    const lineas: string[] = [];
    await conVercel(
      SECRETO,
      async (vercel) => {
        await vercel.inject(visitante('198.51.100.9'));
      },
      { destinoDeLogs: { write: (linea) => void lineas.push(linea) }, nivelDeLogs: 'info' },
    );
    const log = lineas.join('');
    expect(log).toContain('"remoteAddress":"198.51.100.9"');
    expect(log).not.toContain(SECRETO);
    expect(log).not.toContain(IP_DE_VERCEL);
  });
});

// ─── Por persona en el panel (ADR-22) ────────────────────────────────────────

/** Una app con usuarios de prueba, todos "detrás del mismo router" (misma IP). */
async function restaurante(
  prueba: (contexto: {
    appDelRestaurante: FastifyInstance;
    caja: { sesion: string };
    cocina: { sesion: string };
    credencialesCaja: Credenciales;
  }) => Promise<void>,
) {
  await enTransaccionDesechable(db, async (tx) => {
    const appDelRestaurante = await construirApp({ db: tx });
    try {
      const credencialesCaja = await crearUsuarioDePrueba(tx, 'OPERADOR', 'caja@prueba.test');
      const caja = await iniciarSesion(appDelRestaurante, credencialesCaja);
      const cocina = await iniciarSesion(
        appDelRestaurante,
        await crearUsuarioDePrueba(tx, 'OPERADOR', 'cocina@prueba.test'),
      );
      await prueba({ appDelRestaurante, caja, cocina, credencialesCaja });
    } finally {
      await appDelRestaurante.close();
    }
  });
}

const ROUTER_DEL_RESTAURANTE = '198.51.100.7';
const QUIEN_SOY: InjectOptions = { method: 'GET', url: '/api/v1/auth/sesion' };

async function repetirEn(
  destino: FastifyInstance,
  veces: number,
  opciones: InjectOptions,
): Promise<number[]> {
  const estados: number[] = [];
  for (let i = 0; i < veces; i++) estados.push((await destino.inject(opciones)).statusCode);
  return estados;
}

/** Un pase con la forma correcta pero FIRMA INVENTADA (sin conocer el secreto). */
function paseFalsificado(sub: string): string {
  const parte = (objeto: object) => Buffer.from(JSON.stringify(objeto)).toString('base64url');
  return `${parte({ alg: 'HS256', typ: 'JWT' })}.${parte({ sub, ver: 0, exp: 4_102_444_800 })}.firma-inventada`;
}

describe('límite de solicitudes por persona en el panel', () => {
  it('dos empleados detrás del MISMO router no se bloquean entre sí', async () => {
    await restaurante(async ({ appDelRestaurante, caja, cocina }) => {
      const desdeElRouter = { ...QUIEN_SOY, remoteAddress: ROUTER_DEL_RESTAURANTE };

      const estadosCaja = await repetirEn(appDelRestaurante, env.LIMITE_GENERAL_POR_MINUTO + 1, {
        ...desdeElRouter,
        cookies: caja,
      });
      const cocinaDespues = await appDelRestaurante.inject({ ...desdeElRouter, cookies: cocina });
      const clienteDespues = await appDelRestaurante.inject({
        method: 'GET',
        url: '/api/v1/restaurante',
        remoteAddress: ROUTER_DEL_RESTAURANTE,
      });

      expect(estadosCaja.at(-1)).toBe(429); // la caja sí agotó SU cupo
      expect(cocinaDespues.statusCode).toBe(200); // la cocina sigue trabajando
      expect(clienteDespues.statusCode).toBe(200); // y el wifi de clientes también
    });
  });

  it('el cupo sigue a la persona aunque cambie de red (wifi → datos del celular)', async () => {
    await restaurante(async ({ appDelRestaurante, caja }) => {
      await repetirEn(appDelRestaurante, env.LIMITE_GENERAL_POR_MINUTO, {
        ...QUIEN_SOY,
        cookies: caja,
        remoteAddress: ROUTER_DEL_RESTAURANTE,
      });

      const desdeOtraRed = await appDelRestaurante.inject({
        ...QUIEN_SOY,
        cookies: caja,
        remoteAddress: '203.0.113.99',
      });

      expect(desdeOtraRed.statusCode).toBe(429);
    });
  });

  it('pases con firma INVENTADA cuentan por IP: inventarse usuarios no da cupos nuevos', async () => {
    await restaurante(async ({ appDelRestaurante }) => {
      const estados: number[] = [];
      for (let i = 0; i <= env.LIMITE_GENERAL_POR_MINUTO; i++) {
        const sub = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
        const respuesta = await appDelRestaurante.inject({
          ...QUIEN_SOY,
          cookies: { sesion: paseFalsificado(sub) },
          remoteAddress: '203.0.113.66',
        });
        estados.push(respuesta.statusCode);
      }

      expect(estados.slice(0, -1).every((estado) => estado === 401)).toBe(true);
      expect(estados.at(-1)).toBe(429);
    });
  });

  it('el login cuenta SIEMPRE por IP: tener sesión no da intentos extra de contraseña', async () => {
    await restaurante(async ({ appDelRestaurante, caja, credencialesCaja }) => {
      const intento = {
        method: 'POST' as const,
        url: '/api/v1/auth/login',
        payload: { email: credencialesCaja.email, contrasena: 'no-es-esta-123' },
        remoteAddress: ROUTER_DEL_RESTAURANTE,
      };

      // Se gastan los intentos CON el pase de la caja...
      await repetirEn(appDelRestaurante, env.LIMITE_INICIO_SESION_POR_15_MINUTOS, {
        ...intento,
        cookies: caja,
      });
      // ...y sin pase, desde la misma IP, ya no quedan
      const sinPase = await appDelRestaurante.inject(intento);

      expect(sinPase.statusCode).toBe(429);
    });
  });
});
