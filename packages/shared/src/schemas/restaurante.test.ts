import { describe, expect, it } from 'vitest';
import { formatoRegionalSchema } from './restaurante';

describe('formatoRegionalSchema', () => {
  it.each(['es-CO', 'en-US', 'es-MX', 'es-419', 'pt-BR', 'es'])('acepta "%s"', (valor) => {
    expect(formatoRegionalSchema.safeParse(valor).success).toBe(true);
  });

  it.each(['Colombia', 'es_CO', '', 'español'])('rechaza "%s"', (valor) => {
    expect(formatoRegionalSchema.safeParse(valor).success).toBe(false);
  });
});
