/**
 * render.yaml (la API en producción, ADR-23) revisado ANTES de desplegar: un
 * error aquí solo se descubriría en Render, con el restaurante sin servicio.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { construirApp } from '../app';
import { esquemaEnv } from '../shared/config/env';
import { cerrarConexion, db } from '../shared/db/cliente';

const raiz = (ruta: string) => fileURLToPath(new URL(`../../../../${ruta}`, import.meta.url));

interface VariableRender {
  key: string;
  value?: string;
  sync?: boolean;
  generateValue?: boolean;
}
interface ServicioRender {
  type: string;
  runtime: string;
  plan: string;
  dockerfilePath: string;
  dockerContext: string;
  healthCheckPath: string;
  autoDeployTrigger: string;
  buildFilter: { paths: string[]; ignoredPaths?: string[] };
  envVars: VariableRender[];
}

const blueprint = parse(readFileSync(raiz('render.yaml'), 'utf8')) as {
  services: ServicioRender[];
};
const [api] = blueprint.services;
const variable = (clave: string) => api!.envVars.find((v) => v.key === clave);

afterAll(async () => {
  await cerrarConexion();
});

describe('render.yaml', () => {
  it('un único servicio web, Docker, plan gratuito', () => {
    expect(blueprint.services).toHaveLength(1);
    expect(api).toMatchObject({ type: 'web', runtime: 'docker', plan: 'free' });
  });

  it('construye con el Dockerfile de la API y todo el monorepo como contexto', () => {
    expect(existsSync(raiz(api!.dockerfilePath))).toBe(true);
    expect(api!.dockerfilePath).toBe('./apps/api/Dockerfile');
    expect(api!.dockerContext).toBe('.');
  });

  it('arranca con el CMD de la imagen: migra y SOLO si sale bien, el servidor', () => {
    // Sin dockerCommand: el campo de Render no interpreta comillas como una
    // terminal y el primer despliegue real falló ("not found", estado 127)
    expect(api).not.toHaveProperty('dockerCommand');
    const dockerfile = readFileSync(raiz('apps/api/Dockerfile'), 'utf8');
    const lineaCmd = dockerfile.split('\n').find((linea) => linea.startsWith('CMD '));
    // Forma "exec" (JSON): Docker no la pasa por un shell, cada elemento es un argumento
    expect(JSON.parse(lineaCmd!.slice(4))).toEqual([
      '/bin/sh',
      '-c',
      'node dist/migrar.js && exec node --enable-source-maps dist/server.js',
    ]);
    // Los dos archivos los produce el build (tsup)
    const tsup = readFileSync(raiz('apps/api/tsup.config.ts'), 'utf8');
    expect(tsup).toContain("server: 'src/server.ts'");
    expect(tsup).toContain("migrar: 'src/db/migrar.ts'");
  });

  it('el chequeo de salud apunta a una ruta que existe y responde 200', async () => {
    const app = await construirApp({ db });
    try {
      const respuesta = await app.inject({ method: 'GET', url: api!.healthCheckPath });
      expect(respuesta.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it('solo despliega si el CI pasó, y solo cuando cambia algo de la API', () => {
    expect(api!.autoDeployTrigger).toBe('checksPass');
    expect(api!.buildFilter.paths).toEqual(
      expect.arrayContaining(['apps/api/**', 'packages/shared/**', 'pnpm-lock.yaml']),
    );
    expect(api!.buildFilter.paths).not.toContain('apps/web/**');
  });

  it('ningún secreto está escrito en el archivo: Render los pide o los genera', () => {
    for (const clave of ['DATABASE_URL', 'PROXY_SECRETO', 'CORS_ORIGINS']) {
      expect(variable(clave), clave).toEqual({ key: clave, sync: false });
    }
    expect(variable('SESION_SECRETO')).toEqual({ key: 'SESION_SECRETO', generateValue: true });
  });

  it('con valores de ejemplo para los secretos, la API acepta la configuración completa', () => {
    const ejemplo: Record<string, string> = {
      DATABASE_URL:
        'postgresql://usuario:clave@ep-ejemplo.us-east-1.aws.neon.tech/neondb?sslmode=require',
      SESION_SECRETO: 'x'.repeat(44), // generateValue: 256 bits en base64
      PROXY_SECRETO: 'y'.repeat(48),
      CORS_ORIGINS: 'https://mi-restaurante.vercel.app',
      PORT: '10000', // lo pone Render
    };
    const variables = Object.fromEntries(
      api!.envVars.map(({ key, value }) => [key, value ?? ejemplo[key]]),
    );

    const resultado = esquemaEnv.safeParse({ ...variables, PORT: ejemplo.PORT });

    expect(resultado.error).toBeUndefined();
    expect(resultado.data).toMatchObject({
      NODE_ENV: 'production',
      API_PORT: 10000,
      TRUST_PROXY: 'loopback,uniquelocal',
    });
    // Sin errores de tipeo: cada variable del archivo la conoce la API
    // (Zod descarta las desconocidas al validar)
    for (const { key } of api!.envVars) {
      expect(Object.keys(resultado.data ?? {}), key).toContain(key);
    }
  });
});

// ─── La IP del visitante en Render ───────────────────────────────────────────
//
// Visto en los logs del primer despliegue: el proxy de Render le entrega cada
// petición a la API desde 127.0.0.1 (dentro del mismo contenedor) y el chequeo
// de salud llega desde su red privada (10.x). Con TRUST_PROXY=uniquelocal la
// API no confiaba en 127.0.0.1 y TODOS los visitantes eran "127.0.0.1": un
// solo cupo de 5 intentos de login para todo el mundo.

describe('render.yaml: la API ve la IP real de cada visitante', () => {
  const SECRETO = 'pulsera-de-prueba-con-mas-de-32-caracteres';
  const PROXY_DE_RENDER = '127.0.0.1';

  /** Hace una petición con la configuración de render.yaml y devuelve la IP que registró el log. */
  async function ipRegistrada(peticion: {
    remoteAddress?: string;
    headers?: Record<string, string>;
  }): Promise<string | undefined> {
    const lineas: string[] = [];
    const app = await construirApp({
      db,
      confiarEnProxy: variable('TRUST_PROXY')!.value!,
      proxyConSecreto: { secreto: SECRETO, encabezadoIp: variable('PROXY_ENCABEZADO_IP')!.value! },
      destinoDeLogs: { write: (linea) => void lineas.push(linea) },
      nivelDeLogs: 'info',
    });
    try {
      await app.inject({
        method: 'GET',
        url: '/api/v1/salud',
        remoteAddress: PROXY_DE_RENDER,
        ...peticion,
      });
    } finally {
      await app.close();
    }
    return /"remoteAddress":"([^"]+)"/.exec(lineas.join(''))?.[1];
  }

  it('directo a Render: la IP que agregó el proxy, no 127.0.0.1', async () => {
    expect(await ipRegistrada({ headers: { 'x-forwarded-for': '198.51.100.7' } })).toBe(
      '198.51.100.7',
    );
  });

  it('directo a Render: inventar X-Forwarded-For no sirve (el proxy agrega la real al final)', async () => {
    const ip = await ipRegistrada({
      headers: { 'x-forwarded-for': '203.0.113.66, 198.51.100.7' },
    });
    expect(ip).toBe('198.51.100.7');
  });

  it('por Vercel (con la pulsera): la IP del visitante, no la de Vercel', async () => {
    const ip = await ipRegistrada({
      headers: {
        'x-forwarded-for': '198.51.100.8, 76.76.21.21',
        'x-real-ip': '198.51.100.8',
        'x-proxy-secreto': SECRETO,
      },
    });
    expect(ip).toBe('198.51.100.8');
  });

  it('una IP pública que conecta directo no puede inventar su IP', async () => {
    const ip = await ipRegistrada({
      remoteAddress: '203.0.113.200',
      headers: { 'x-forwarded-for': '198.51.100.7' },
    });
    expect(ip).toBe('203.0.113.200');
  });
});
