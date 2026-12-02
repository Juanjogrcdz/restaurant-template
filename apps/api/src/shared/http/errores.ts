import type { ErrorApi } from '@restaurante/shared';
import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError, z } from 'zod';

/**
 * Error esperado del negocio ("el plato está agotado", "el restaurante está
 * cerrado"). Lo lanza cualquier slice y el manejador central lo convierte en
 * una respuesta HTTP con el formato estándar.
 */
export class ErrorDeAplicacion extends Error {
  constructor(
    readonly statusCode: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorDeAplicacion';
  }
}

function cuerpo(codigo: string, mensaje: string, detalles?: unknown): ErrorApi {
  return { error: { codigo, mensaje, ...(detalles !== undefined && { detalles }) } };
}

function esErrorDeFastify(error: unknown): error is FastifyError {
  return error instanceof Error && 'statusCode' in error;
}

/**
 * Un solo lugar decide cómo se ve un error. Como la recepción de un hotel:
 * pase lo que pase adentro, al huésped se le responde siempre con el mismo
 * formato y sin mostrarle el cuarto de máquinas.
 */
export function registrarManejoDeErrores(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    // 1. Errores esperados del negocio
    if (error instanceof ErrorDeAplicacion) {
      return reply.code(error.statusCode).send(cuerpo(error.codigo, error.message, error.detalles));
    }

    // 2. Datos de entrada inválidos (validación con Zod en un slice)
    if (error instanceof ZodError) {
      return reply
        .code(400)
        .send(cuerpo('VALIDACION', 'Los datos enviados no son válidos', z.flattenError(error)));
    }

    // 3. Errores del cliente detectados por Fastify (JSON mal formado, etc.)
    if (esErrorDeFastify(error) && error.statusCode !== undefined && error.statusCode < 500) {
      return reply.code(error.statusCode).send(cuerpo('SOLICITUD_INVALIDA', error.message));
    }

    // 4. Cualquier otra cosa es un bug: se registra completo en los logs, pero
    //    al cliente NUNCA se le muestran detalles internos (rutas, SQL, stack).
    request.log.error({ err: error }, 'Error no controlado');
    return reply.code(500).send(cuerpo('ERROR_INTERNO', 'Ocurrió un error inesperado'));
  });

  app.setNotFoundHandler((request, reply) => {
    return reply
      .code(404)
      .send(cuerpo('RUTA_NO_ENCONTRADA', `No existe la ruta ${request.method} ${request.url}`));
  });
}
