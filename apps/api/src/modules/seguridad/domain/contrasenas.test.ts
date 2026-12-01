import { describe, expect, it } from 'vitest';
import { hashearContrasena, verificarContrasena } from './contrasenas';

describe('contraseñas (Argon2id)', () => {
  it('nunca guarda la contraseña en texto plano', async () => {
    const hash = await hashearContrasena('MiClave#2026');

    expect(hash).not.toContain('MiClave#2026');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  });

  it('verifica la contraseña correcta', async () => {
    const hash = await hashearContrasena('MiClave#2026');

    await expect(verificarContrasena(hash, 'MiClave#2026')).resolves.toBe(true);
  });

  it('rechaza una contraseña distinta, aunque solo cambie una letra', async () => {
    const hash = await hashearContrasena('MiClave#2026');

    await expect(verificarContrasena(hash, 'miClave#2026')).resolves.toBe(false);
  });

  it('genera hashes distintos para la misma contraseña (sal aleatoria)', async () => {
    const [hashA, hashB] = await Promise.all([
      hashearContrasena('repetida'),
      hashearContrasena('repetida'),
    ]);

    expect(hashA).not.toBe(hashB);
  });
});
