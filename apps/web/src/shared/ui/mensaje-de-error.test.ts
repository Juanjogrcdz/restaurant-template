import { describe, expect, it } from 'vitest';
import { ErrorDeApi } from '../api/cliente';
import { mensajeAmigable } from './mensaje-de-error';

describe('mensajeAmigable', () => {
  it.each([
    [new ErrorDeApi(null, 'SIN_CONEXION', ''), /conexión a internet/],
    [new ErrorDeApi(503, 'RESTAURANTE_NO_CONFIGURADO', ''), /configurando/],
    [new ErrorDeApi(502, 'ERROR_DESCONOCIDO', ''), /problema temporal/],
    [new ErrorDeApi(400, 'VALIDACION', ''), /Algo salió mal/],
    [new Error('bug'), /Algo salió mal/],
  ])('%o → %s', (error, esperado) => {
    expect(mensajeAmigable(error)).toMatch(esperado);
  });

  it('nunca muestra detalles técnicos al usuario', () => {
    const error = new ErrorDeApi(500, 'ERROR_INTERNO', 'relation "platos" does not exist');

    expect(mensajeAmigable(error)).not.toContain('platos');
  });
});
