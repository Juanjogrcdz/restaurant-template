import { describe, expect, it } from 'vitest';
import { inicioSesionSchema } from './seguridad';

describe('inicioSesionSchema', () => {
  it('normaliza el email (espacios y mayúsculas) pero NO toca la contraseña', () => {
    expect(
      inicioSesionSchema.parse({ email: '  Admin@Demo.COM ', contrasena: ' clave con espacios ' }),
    ).toEqual({ email: 'admin@demo.com', contrasena: ' clave con espacios ' });
  });

  it.each([
    ['email sin @', { email: 'admin.demo.com', contrasena: 'x' }],
    ['contraseña vacía', { email: 'a@b.co', contrasena: '' }],
    ['contraseña gigante', { email: 'a@b.co', contrasena: 'x'.repeat(201) }],
    ['email de más de 150', { email: `${'a'.repeat(150)}@b.co`, contrasena: 'x' }],
  ])('rechaza: %s', (_caso, entrada) => {
    expect(inicioSesionSchema.safeParse(entrada).success).toBe(false);
  });
});
