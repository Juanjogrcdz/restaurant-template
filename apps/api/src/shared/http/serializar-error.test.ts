/**
 * Los logs no deben guardar datos personales cuando falla la base de datos.
 *
 * La prueba de integración provoca un fallo REAL del INSERT de un pedido:
 * dentro de la transacción desechable se agrega una restricción imposible
 * (en PostgreSQL hasta el ALTER TABLE se deshace con el ROLLBACK). `NOT VALID`:
 * solo aplica a filas nuevas, no a los pedidos que ya existan.
 */
import { DrizzleQueryError, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { construirApp } from '../../app';
import { cerrarConexion, db } from '../db/cliente';
import { idDePlato } from '../pruebas/datos-de-catalogo';
import { enTransaccionDesechable } from '../pruebas/transaccion-desechable';
import { serializarError } from './serializar-error';

afterAll(async () => {
  await cerrarConexion();
});

/** Datos personales de prueba: NINGUNO debe aparecer en los logs. */
const PRIVADOS = ['Ana Privada', '3009998877', 'Calle Secreta 123', 'Timbre azul'];

describe('serializarError', () => {
  it('quita los valores de la consulta del mensaje, el stack y los campos', () => {
    const causa = Object.assign(new Error('violates check constraint "x"'), {
      code: '23514',
      constraint_name: 'x',
      detail: 'Failing row contains (Ana Privada, 3009998877).',
      parameters: ['Ana Privada'],
    });
    const error = new DrizzleQueryError(
      'insert into "pedidos" values ($1, $2)',
      ['Ana Privada', '3009998877'],
      causa,
    );

    const serializado = serializarError(error);
    const texto = JSON.stringify(serializado);

    for (const dato of PRIVADOS) expect(texto).not.toContain(dato);
    // Lo útil para diagnosticar sí queda
    expect(serializado).toMatchObject({
      type: 'DrizzleQueryError',
      message: 'Failed query: insert into "pedidos" values ($1, $2)\nparams: [omitidos]',
      query: 'insert into "pedidos" values ($1, $2)',
      cause: { code: '23514', constraint_name: 'x', message: 'violates check constraint "x"' },
    });
    expect((serializado as { stack: string }).stack).toContain('at ');
  });

  it('un error común conserva mensaje y stack; una causa que no es Error pasa igual', () => {
    const error = new TypeError('x is undefined', { cause: 'texto' });

    expect(serializarError(error)).toMatchObject({
      type: 'TypeError',
      message: 'x is undefined',
      cause: 'texto',
    });
  });

  it('una cadena de causas cíclica no cuelga el registro', () => {
    const a = new Error('a');
    const b = new Error('b', { cause: a });
    a.cause = b;

    expect(() => JSON.stringify(serializarError(a))).not.toThrow();
  });
});

describe('Log de un error real al guardar un pedido', () => {
  it('registra la restricción que falló, pero ni nombre, ni teléfono, ni dirección', async () => {
    const lineas: string[] = [];
    await enTransaccionDesechable(db, async (tx) => {
      await tx.execute(
        sql`alter table pedidos add constraint auditoria_falla check (false) not valid`,
      );
      const app = await construirApp({
        db: tx,
        reloj: () => new Date('2026-12-01T12:00:00-05:00'), // martes, abierto
        destinoDeLogs: { write: (linea) => lineas.push(linea) },
      });
      try {
        const respuesta = await app.inject({
          method: 'POST',
          url: '/api/v1/pedidos',
          payload: {
            nombreCliente: 'Ana Privada',
            telefonoContacto: '3009998877',
            tipoEntrega: 'DOMICILIO',
            direccionEntrega: 'Calle Secreta 123',
            notasGenerales: 'Timbre azul',
            items: [{ platoId: await idDePlato(tx, 'Limonada de coco'), cantidad: 1 }],
          },
        });
        expect(respuesta.statusCode).toBe(500);
        expect(respuesta.body).not.toContain('auditoria_falla');
      } finally {
        await app.close();
      }
    });

    const log = lineas.join('\n');
    expect(log).toContain('auditoria_falla'); // el diagnóstico está
    for (const dato of PRIVADOS) expect(log).not.toContain(dato);
  });
});
