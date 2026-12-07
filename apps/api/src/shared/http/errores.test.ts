import { errorApiSchema } from '@restaurante/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ErrorDeAplicacion, registrarManejoDeErrores } from './errores';

describe('manejo centralizado de errores', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = Fastify();
    registrarManejoDeErrores(app);

    // Rutas de prueba que simulan cada tipo de error
    app.get('/negocio', () => {
      throw new ErrorDeAplicacion(409, 'PLATO_AGOTADO', 'El plato está agotado', { platoId: 'x' });
    });
    app.get('/validacion', () =>
      z.object({ cantidad: z.number().positive() }).parse({ cantidad: -1 }),
    );
    app.get('/bug', () => {
      throw new Error('connect ECONNREFUSED 10.0.0.5:5432 (secreto interno)');
    });
    app.post('/json', () => ({ ok: true }));

    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('convierte un ErrorDeAplicacion en su código HTTP y formato estándar', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/negocio' });

    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json()).toEqual({
      error: {
        codigo: 'PLATO_AGOTADO',
        mensaje: 'El plato está agotado',
        detalles: { platoId: 'x' },
      },
    });
  });

  it('responde 400 VALIDACION con el detalle de los campos cuando Zod rechaza los datos', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/validacion' });
    const cuerpo = errorApiSchema.parse(respuesta.json());

    expect(respuesta.statusCode).toBe(400);
    expect(cuerpo.error.codigo).toBe('VALIDACION');
    const detalles = cuerpo.error.detalles as { fieldErrors: Record<string, string[]> };
    expect(detalles.fieldErrors.cantidad).toHaveLength(1);
  });

  it('responde 500 sin filtrar detalles internos ante un error inesperado', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/bug' });

    expect(respuesta.statusCode).toBe(500);
    expect(respuesta.json()).toEqual({
      error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado' },
    });
    expect(respuesta.body).not.toContain('ECONNREFUSED');
  });

  it('responde 400 ante un JSON mal formado', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/json',
      headers: { 'content-type': 'application/json' },
      payload: '{ "nombre": ',
    });

    expect(respuesta.statusCode).toBe(400);
    expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('SOLICITUD_INVALIDA');
  });

  it('responde 404 con el formato estándar para rutas inexistentes', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/no-existe' });

    expect(respuesta.statusCode).toBe(404);
    expect(errorApiSchema.parse(respuesta.json()).error.codigo).toBe('RUTA_NO_ENCONTRADA');
  });
});
