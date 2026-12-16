import { describe, expect, it } from 'vitest';
import {
  cambioUsuarioSchema,
  contrasenaNuevaSchema,
  inicioSesionSchema,
  usuarioNuevoSchema,
} from './seguridad';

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

describe('contrasenaNuevaSchema (política de contraseñas)', () => {
  it.each([
    ['frase con espacios', 'pollo asado con papas'],
    ['exactamente 12', 'abcdefghijkl'],
    ['sin mayúsculas ni símbolos (no se exigen)', 'contrasenalarga'],
  ])('acepta: %s', (_caso, contrasena) => {
    expect(contrasenaNuevaSchema.parse(contrasena)).toBe(contrasena);
  });

  it.each([
    ['11 caracteres', 'abcdefghijk'],
    ['12 contando espacios de relleno', '  abcdefghi '],
    ['más de 200', 'x'.repeat(201)],
  ])('rechaza: %s', (_caso, contrasena) => {
    expect(contrasenaNuevaSchema.safeParse(contrasena).success).toBe(false);
  });
});

describe('usuarioNuevoSchema y cambioUsuarioSchema', () => {
  it('normaliza el email como el login (así luego puede ingresar)', () => {
    expect(
      usuarioNuevoSchema.parse({
        email: ' Mesero@Fonda.TEST ',
        rol: 'OPERADOR',
        contrasena: 'pollo asado con papas',
      }),
    ).toMatchObject({ email: 'mesero@fonda.test' });
  });

  it.each([
    ['rol inexistente', { email: 'a@b.co', rol: 'SUPREMO', contrasena: 'x'.repeat(12) }],
    ['sin contraseña', { email: 'a@b.co', rol: 'ADMIN' }],
  ])('usuario nuevo rechaza: %s', (_caso, entrada) => {
    expect(usuarioNuevoSchema.safeParse(entrada).success).toBe(false);
  });

  it.each([
    ['vacío', {}],
    ['campo desconocido (p. ej. intentar cambiar el email)', { email: 'otro@b.co' }],
    // Sin .strict(), Zod BORRARÍA "email" en silencio y aplicaría solo "activo":
    // quien lo envió creería que cambió el email
    ['campo válido + uno desconocido', { activo: false, email: 'otro@b.co' }],
    ['activo como texto', { activo: 'false' }],
  ])('cambio rechaza: %s', (_caso, entrada) => {
    expect(cambioUsuarioSchema.safeParse(entrada).success).toBe(false);
  });

  it('cambio acepta solo el rol, solo el estado, o ambos', () => {
    expect(cambioUsuarioSchema.parse({ rol: 'ADMIN' })).toEqual({ rol: 'ADMIN' });
    expect(cambioUsuarioSchema.parse({ activo: false })).toEqual({ activo: false });
    expect(cambioUsuarioSchema.parse({ rol: 'OPERADOR', activo: true })).toEqual({
      rol: 'OPERADOR',
      activo: true,
    });
  });
});
