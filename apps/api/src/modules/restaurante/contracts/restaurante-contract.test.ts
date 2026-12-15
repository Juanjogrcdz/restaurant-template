import { afterAll, describe, expect, it } from 'vitest';
import { cerrarConexion, db } from '../../../shared/db/cliente';
import { datosDemo } from '../../../db/seed/datos-demo';
import { crearRestauranteContract } from './restaurante-contract';

afterAll(async () => {
  await cerrarConexion();
});

describe('restauranteContract.estaAbiertoAhora', () => {
  it('responde true durante el horario de atención', async () => {
    const contrato = crearRestauranteContract({
      db,
      reloj: () => new Date('2026-12-01T12:00:00-05:00'), // martes mediodía en Bogotá
    });

    await expect(contrato.estaAbiertoAhora()).resolves.toBe(true);
  });

  it('responde false fuera del horario', async () => {
    const contrato = crearRestauranteContract({
      db,
      reloj: () => new Date('2026-11-30T12:00:00-05:00'), // lunes: día de descanso
    });

    await expect(contrato.estaAbiertoAhora()).resolves.toBe(false);
  });
});

describe('restauranteContract.obtenerDatosDeVenta', () => {
  it('devuelve solo el teléfono, la moneda y el formato regional', async () => {
    const contrato = crearRestauranteContract({ db, reloj: () => new Date() });

    await expect(contrato.obtenerDatosDeVenta()).resolves.toEqual({
      telefonoWhatsapp: datosDemo.configuracion.telefonoWhatsapp,
      monedaCodigo: datosDemo.configuracion.monedaCodigo,
      formatoRegional: datosDemo.configuracion.formatoRegional,
    });
  });
});

describe('restauranteContract.obtenerZonaHoraria', () => {
  it('devuelve la zona horaria configurada', async () => {
    const contrato = crearRestauranteContract({ db, reloj: () => new Date() });

    await expect(contrato.obtenerZonaHoraria()).resolves.toBe(datosDemo.configuracion.zonaHoraria);
  });
});
