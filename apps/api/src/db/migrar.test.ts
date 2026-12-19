/**
 * El script de migraciones debe funcionar con SOLO DATABASE_URL, como en el
 * despliegue (y en el CI: "Migraciones ejecutadas desde la imagen de
 * producción"). Se ejecuta en un proceso aparte con un entorno VACÍO salvo
 * esa variable: si alguien vuelve a hacer que dependa del entorno completo
 * de la API (SESION_SECRETO, CORS...), esta prueba falla aquí y no en el
 * despliegue.
 */
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const ejecutar = promisify(execFile);
const script = fileURLToPath(new URL('./migrar.ts', import.meta.url));
// Desde la carpeta de la API: ahí se resuelve `--import tsx` (la suite completa
// se lanza desde la raíz del repositorio, donde tsx no está instalado)
const carpetaApi = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Variables del SISTEMA OPERATIVO que todo proceso necesita (no son de la
 * API). En Windows, sin SystemRoot el proceso ni siquiera puede abrir
 * conexiones de red: la prueba fallaría por eso y no por lo que se prueba.
 */
const entornoDelSistema = Object.fromEntries(
  ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'windir', 'ComSpec', 'TEMP', 'TMP']
    .map((nombre) => [nombre, process.env[nombre]])
    .filter((par): par is [string, string] => par[1] !== undefined),
);

/** Corre el script con un entorno mínimo (sin heredar las variables de la API). */
const migrarCon = (entorno: Record<string, string>) =>
  ejecutar(process.execPath, ['--import', 'tsx', script], {
    cwd: carpetaApi,
    env: { ...entornoDelSistema, ...entorno },
    timeout: 60_000,
  });

describe('Script de migraciones (db/migrar.ts)', () => {
  it('funciona con SOLO DATABASE_URL (sin SESION_SECRETO ni el resto del entorno de la API)', async () => {
    const { stdout, stderr } = await migrarCon({ DATABASE_URL: process.env.DATABASE_URL! });

    expect(stdout).toContain('✅ Migraciones aplicadas');
    // Sin los avisos (NOTICE) de PostgreSQL ensuciando el registro
    expect(stdout + stderr).not.toMatch(/NOTICE|already exists/);
  }, 60_000);

  it('sin DATABASE_URL termina con error y lo explica (sin mostrar otras variables)', async () => {
    const fallo = await migrarCon({}).then(
      () => null,
      (error: unknown) => error as { code: number; stderr: string },
    );

    expect(fallo?.code).toBe(1);
    expect(fallo?.stderr).toContain('DATABASE_URL inválida');
    expect(fallo?.stderr).not.toContain('SESION_SECRETO');
  }, 60_000);
});
