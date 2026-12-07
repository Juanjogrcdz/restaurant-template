/**
 * Pruebas de INTEGRACIÓN del slice #1. Usan PostgreSQL con los datos demo
 * (pnpm db:setup en local; el CI ejecuta el seed antes de las pruebas).
 */
import { errorApiSchema, perfilRestauranteSchema } from '@restaurante/shared';
import { eq } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../../../app';
import { configuracionRestaurante } from '../../../../db/schema/restaurante';
import { datosDemo } from '../../../../db/seed/datos-demo';
import { type BaseDeDatos, cerrarConexion, db } from '../../../../shared/db/cliente';
import { enTransaccionDesechable } from '../../../../shared/pruebas/transaccion-desechable';

/** Reloj detenido en una hora local de Bogotá. */
const relojEn = (fechaHoraBogota: string) => () => new Date(`${fechaHoraBogota}:00-05:00`);

async function pedirPerfil(opciones: { db?: BaseDeDatos; reloj?: () => Date } = {}) {
  const app = await construirApp({ db: opciones.db ?? db, reloj: opciones.reloj });
  try {
    return await app.inject({ method: 'GET', url: '/api/v1/restaurante' });
  } finally {
    await app.close();
  }
}

afterAll(async () => {
  await cerrarConexion();
});

describe('GET /api/v1/restaurante', () => {
  it('responde 200 con un cuerpo que cumple el contrato compartido con la web', async () => {
    const respuesta = await pedirPerfil();

    expect(respuesta.statusCode).toBe(200);
    // Si la API cambia su respuesta sin actualizar el esquema de shared, esto falla
    const perfil = perfilRestauranteSchema.parse(respuesta.json());
    expect(perfil.nombreComercial).toBe(datosDemo.configuracion.nombreComercial);
    expect(perfil.zonaHoraria).toBe('America/Bogota');
  });

  it('incluye los 7 días ordenados de domingo a sábado', async () => {
    const perfil = perfilRestauranteSchema.parse((await pedirPerfil()).json());

    expect(perfil.horarios.map((turno) => turno.diaSemana)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it.each([
    ['viernes 23:30 (turno nocturno)', '2026-12-04T23:30', true],
    ['sábado 01:30 (sigue el turno del viernes)', '2026-12-05T01:30', true],
    ['lunes 13:00 (día de descanso)', '2026-11-30T13:00', false],
    ['martes 22:00 (hora exacta de cierre)', '2026-12-01T22:00', false],
  ])('calcula abiertoAhora en la zona del restaurante: %s → %s', async (_caso, hora, esperado) => {
    const perfil = perfilRestauranteSchema.parse(
      (await pedirPerfil({ reloj: relojEn(hora) })).json(),
    );

    expect(perfil.abiertoAhora).toBe(esperado);
  });

  it('incluye el formato regional que configuró el dueño', async () => {
    await enTransaccionDesechable(db, async (tx) => {
      await tx
        .update(configuracionRestaurante)
        .set({ formatoRegional: 'en-US', monedaCodigo: 'USD' })
        .where(eq(configuracionRestaurante.id, 1));

      const perfil = perfilRestauranteSchema.parse((await pedirPerfil({ db: tx })).json());

      expect(perfil).toMatchObject({ formatoRegional: 'en-US', monedaCodigo: 'USD' });
    });
  });

  it('la base de datos rechaza un formato regional mal escrito (CHECK)', async () => {
    await expect(
      enTransaccionDesechable(db, async (tx) => {
        await tx
          .update(configuracionRestaurante)
          .set({ formatoRegional: 'Colombia' })
          .where(eq(configuracionRestaurante.id, 1));
      }),
    ).rejects.toThrow();
  });

  it('responde 503 RESTAURANTE_NO_CONFIGURADO si falta la configuración', async () => {
    // Borra la configuración dentro de una transacción que se deshace al final:
    // la base de datos queda intacta para las demás pruebas.
    await enTransaccionDesechable(db, async (tx) => {
      await tx.delete(configuracionRestaurante).where(eq(configuracionRestaurante.id, 1));

      const respuesta = await pedirPerfil({ db: tx });

      expect(respuesta.statusCode).toBe(503);
      expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe(
        'RESTAURANTE_NO_CONFIGURADO',
      );
    });
  });
});
