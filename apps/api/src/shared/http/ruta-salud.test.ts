/**
 * Pruebas de INTEGRACIÓN del endpoint de salud.
 * Requieren PostgreSQL corriendo (pnpm db:up en local; servicio en CI).
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../app';
import { type BaseDeDatos, cerrarConexion, db } from '../db/cliente';

describe('GET /api/v1/salud', () => {
  describe('con la base de datos disponible', () => {
    let app: FastifyInstance;

    beforeAll(async () => {
      app = await construirApp({ db });
    });

    afterAll(async () => {
      await app.close();
      await cerrarConexion();
    });

    it('responde 200 y confirma la conexión a PostgreSQL', async () => {
      // inject(): petición HTTP simulada, sin abrir un puerto real
      const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });

      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json()).toMatchObject({ estado: 'ok', baseDeDatos: 'ok' });
    });
  });

  describe('con la base de datos caída', () => {
    let app: FastifyInstance;

    beforeAll(async () => {
      // Gracias a la inyección de dependencias podemos pasar una base de datos
      // falsa que siempre falla, sin tener que apagar PostgreSQL de verdad.
      const dbCaida = {
        execute: () => Promise.reject(new Error('conexión rechazada')),
      } as unknown as BaseDeDatos;
      app = await construirApp({ db: dbCaida });
    });

    afterAll(async () => {
      await app.close();
    });

    it('responde 503 (servicio no disponible) sin tumbar la API', async () => {
      const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });

      expect(respuesta.statusCode).toBe(503);
      expect(respuesta.json()).toMatchObject({ estado: 'degradado', baseDeDatos: 'error' });
    });
  });
});
