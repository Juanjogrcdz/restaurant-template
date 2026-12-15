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
