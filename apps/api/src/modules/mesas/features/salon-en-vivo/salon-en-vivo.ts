/**
 * SLICE #19 — salon-en-vivo (ADMIN y OPERADOR)
 *   GET /api/v1/admin/salon/eventos     canal SSE (Server-Sent Events)
 *
 * SSE es HTTP normal que NO termina: el servidor deja la respuesta abierta y
 * va escribiendo mensajes de texto. El formato es simple:
 *
 *   event: salon          ← nombre del aviso
 *   data: {"version":7}   ← contenido (JSON)
 *                         ← línea vacía = fin del mensaje
 *
 *   : latido              ← comentario: lo ignora el cliente, pero mantiene
 *                           viva la conexión ante proxies (Vercel corta tras
 *                           120 s sin datos, ADR-24)
 *
 * Reglas:
 *   - Al conectar se envía de inmediato la versión actual: el dispositivo
 *     pide la foto y queda al día (también tras una reconexión).
 *   - El servidor cierra la conexión cuando vence la sesión o a los 10 min
 *     (lo que pase primero). El cliente se reconecta y el GUARDIA vuelve a
 *     revisar el pase: así una cuenta desactivada deja de recibir avisos. (Los
 *     avisos no llevan datos del salón, solo un número: aun así, se corta.)
 *   - Máximo 5 conexiones abiertas por usuario: cada una ocupa memoria y un
 *     socket en el servidor.
 */
import type { FastifyInstance } from 'fastify';
import { ErrorDeAplicacion } from '../../../../shared/http/errores';
import type { SeguridadContract } from '../../../seguridad/contracts/seguridad-contract';
import type { CanalDelSalon } from '../../canal-del-salon';

export interface OpcionesDelCanal {
  /** Cada cuánto se envía un latido (por defecto 25 s). */
  latidoMs?: number;
  /** Duración máxima de una conexión (por defecto 10 min). */
  duracionMaximaMs?: number;
  /** Conexiones abiertas a la vez por usuario (por defecto 5). */
  maxConexionesPorUsuario?: number;
  /** El canal a usar (por defecto, uno nuevo). Las pruebas pasan el suyo para revisarlo. */
  canal?: CanalDelSalon;
}

export const LATIDO_MS = 25_000;
export const DURACION_MAXIMA_MS = 10 * 60_000;
export const MAX_CONEXIONES_POR_USUARIO = 5;

/** ¿En cuántos ms se cierra la conexión? Al vencer la sesión o al máximo, lo primero. */
export function msHastaCerrar(venceEn: Date, ahora: Date, duracionMaximaMs: number): number {
  return Math.max(0, Math.min(venceEn.getTime() - ahora.getTime(), duracionMaximaMs));
}

/** Un mensaje SSE con nombre y datos JSON. */
export const mensajeSalon = (version: number) =>
  `event: salon\ndata: ${JSON.stringify({ version })}\n\n`;

export function registrarSalonEnVivo(
  app: FastifyInstance,
  {
    seguridad,
    canal,
    reloj,
    opciones = {},
  }: {
    seguridad: SeguridadContract;
    canal: CanalDelSalon;
    reloj: () => Date;
    opciones?: OpcionesDelCanal;
  },
): void {
  const {
    latidoMs = LATIDO_MS,
    duracionMaximaMs = DURACION_MAXIMA_MS,
    maxConexionesPorUsuario = MAX_CONEXIONES_POR_USUARIO,
  } = opciones;

  /** Conexiones abiertas por usuario, y cómo cerrarlas todas al apagar. */
  const abiertasPorUsuario = new Map<string, number>();
  const cierres = new Set<() => void>();

  // Al apagar el servidor (o al cerrar la app en una prueba), las conexiones
  // abiertas se terminan: si no, el apagado esperaría para siempre
  app.addHook('preClose', (listo) => {
    for (const cerrar of [...cierres]) cerrar();
    listo();
  });

  app.get(
    '/api/v1/admin/salon/eventos',
    { preHandler: seguridad.exigirRol('ADMIN', 'OPERADOR') },
    (request, reply) => {
      const { id, venceEn } = seguridad.usuarioDe(request);
      const abiertas = abiertasPorUsuario.get(id) ?? 0;
      if (abiertas >= maxConexionesPorUsuario) {
        throw new ErrorDeAplicacion(
          429,
          'DEMASIADAS_CONEXIONES',
          'Tienes demasiadas pantallas del salón abiertas. Cierra alguna e intenta de nuevo.',
        );
      }
      abiertasPorUsuario.set(id, abiertas + 1);

      // "Secuestrar" la respuesta: Fastify deja de manejarla y la escribimos
      // a mano, poco a poco, sin terminarla
      void reply.hijack();
      const salida = reply.raw;
      // Encabezados que ya puso Fastify (CORS, por ejemplo)
      for (const [nombre, valor] of Object.entries(reply.getHeaders())) {
        if (valor !== undefined) salida.setHeader(nombre, valor);
      }
      salida.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        // Privado y sin caché (el gancho "no-store" no corre con hijack)
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        // Pide a los proxies que no junten mensajes (no esperar a "llenar el camión")
        'X-Accel-Buffering': 'no',
        // Al terminar el canal, se cierra también la conexión: no se reutiliza
        // para otra petición. Sin esto queda "en espera" y el apagado del
        // servidor se quedaría esperándola
        Connection: 'close',
      });
      // Si la conexión se cae, el navegador reintenta a los 3 s
      salida.write('retry: 3000\n\n');
      salida.write(mensajeSalon(canal.version()));

      const dejarDeEscuchar = canal.escuchar((version) => salida.write(mensajeSalon(version)));
      const latido = setInterval(() => salida.write(': latido\n\n'), latidoMs);
      const limite = setTimeout(() => cerrar(), msHastaCerrar(venceEn, reloj(), duracionMaximaMs));

      let cerrada = false;
      function cerrar() {
        if (cerrada) return;
        cerrada = true;
        dejarDeEscuchar();
        clearInterval(latido);
        clearTimeout(limite);
        cierres.delete(cerrar);
        const quedan = (abiertasPorUsuario.get(id) ?? 1) - 1;
        if (quedan > 0) abiertasPorUsuario.set(id, quedan);
        else abiertasPorUsuario.delete(id);
        salida.end();
      }
      cierres.add(cerrar);
      // El dispositivo se fue (cerró la app, perdió la red...)
      request.raw.on('close', cerrar);
    },
  );
}
