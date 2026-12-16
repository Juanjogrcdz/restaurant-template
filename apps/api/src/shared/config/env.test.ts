import { describe, expect, it } from 'vitest';
import { esquemaEnv } from './env';

const minimas = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  SESION_SECRETO: 'un-secreto-propio-suficientemente-largo-0123456789',
};

describe('Variables de entorno: SESION_SECRETO', () => {
  it('es obligatorio y de al menos 32 caracteres', () => {
    expect(esquemaEnv.safeParse({ ...minimas, SESION_SECRETO: undefined }).success).toBe(false);
    expect(esquemaEnv.safeParse({ ...minimas, SESION_SECRETO: 'corto' }).success).toBe(false);
    expect(esquemaEnv.safeParse(minimas).success).toBe(true);
  });

  it('en producción rechaza el valor de ejemplo de .env.example (es público)', () => {
    const ejemplo = {
      ...minimas,
      SESION_SECRETO: 'cambia-esto-por-una-clave-larga-y-aleatoria-de-48-bytes',
    };

    expect(esquemaEnv.safeParse({ ...ejemplo, NODE_ENV: 'development' }).success).toBe(true);
    expect(esquemaEnv.safeParse({ ...ejemplo, NODE_ENV: 'production' }).success).toBe(false);
  });
});

describe('Variables de entorno: TRUST_PROXY (direcciones de nuestros proxies)', () => {
  const leer = (TRUST_PROXY?: string) => esquemaEnv.safeParse({ ...minimas, TRUST_PROXY });

  it.each([
    [undefined, false],
    ['false', false],
    ['uniquelocal', 'uniquelocal'],
    ['loopback, uniquelocal', 'loopback, uniquelocal'],
    ['10.0.0.0/8', '10.0.0.0/8'],
    ['::1', '::1'],
  ] as const)('%s → %s', (valor, esperado) => {
    expect(leer(valor).data?.TRUST_PROXY).toBe(esperado);
  });

  it('rechaza "true": confiaría en una IP que el atacante puede inventar', () => {
    expect(leer('true').error?.issues[0]?.message).toMatch(/QUÉ direcciones/);
  });

  it('rechaza un número de saltos: Fastify 5 no confiaría en nada', () => {
    expect(leer('1').error?.issues[0]?.message).toMatch(/número de saltos/);
  });

  it.each(['cualquiera', '1.2.3.4; rm -rf', 'uniquelocal,,'])('rechaza %j', (valor) => {
    expect(leer(valor).success).toBe(false);
  });
});
