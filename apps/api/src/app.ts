import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type RouteOptions } from 'fastify';
import { registrarModuloCatalogo } from './modules/catalogo';
import { crearCatalogoContract } from './modules/catalogo/contracts/catalogo-contract';
import { registrarModuloPedidos } from './modules/pedidos';
import { registrarModuloRestaurante } from './modules/restaurante';
import { crearRestauranteContract } from './modules/restaurante/contracts/restaurante-contract';
import { registrarModuloSeguridad } from './modules/seguridad';
import { crearSeguridadContract } from './modules/seguridad/contracts/seguridad-contract';
import { env } from './shared/config/env';
import type { Dependencias } from './shared/dependencias';
import { ErrorDeAplicacion, registrarManejoDeErrores } from './shared/http/errores';
import { aplicarIpDelProxy, type ProxyConSecreto } from './shared/http/ip-desde-proxy';
import { registrarRutaSalud } from './shared/http/ruta-salud';
import { serializarSolicitud } from './shared/http/serializar-solicitud';
import { serializarError } from './shared/http/serializar-error';

interface OpcionesApp {
  db: Dependencias['db'];
  /** Opcional: por defecto, el reloj real. Las pruebas pueden "detener el tiempo". */
  reloj?: Dependencias['reloj'];
  /**
   * Opcional: por defecto, TRUST_PROXY del entorno. Direcciones de nuestros
   * proxies (false = ninguno). Ver shared/config/env.ts.
   */
  confiarEnProxy?: false | string;
  /** Opcional: por defecto, PROXY_SECRETO, PROXY_ENCABEZADO_IP y PLATAFORMA_ENCABEZADO_IP del entorno (ADR-23). */
  proxyConSecreto?: ProxyConSecreto;
  /**
   * Opcional, para pruebas: los logs de nivel error se escriben aquí (en vez
   * de la consola) para poder revisar QUÉ se registra.
   */
  destinoDeLogs?: { write: (linea: string) => void };
  /** Con destinoDeLogs: desde qué nivel se escribe (por defecto, solo errores). */
  nivelDeLogs?: 'error' | 'info';
  /**
   * Opcional, para auditorías: se llama con CADA ruta que se registra. Permite
   * a una prueba descubrir todas las rutas (incluidas las que se agreguen en
   * el futuro) en vez de depender de una lista escrita a mano.
   */
  alRegistrarRuta?: (ruta: RouteOptions) => void;
}

/**
 * Fábrica de la aplicación: construye Fastify con sus plugins y rutas, pero NO
 * la pone a escuchar en un puerto. Separarlo de server.ts permite que las
 * pruebas de integración creen la app y le hagan peticiones simuladas con
 * `app.inject()`, sin abrir puertos reales.
 *
 * Las dependencias (base de datos y reloj) se reciben como parámetro: las
 * pruebas pueden pasar una base de datos de pruebas o un reloj fijo.
 */
export async function construirApp({
  db,
  reloj = () => new Date(),
  confiarEnProxy = env.TRUST_PROXY,
  proxyConSecreto = {
    secreto: env.PROXY_SECRETO,
    encabezadoIp: env.PROXY_ENCABEZADO_IP,
    encabezadoPlataforma: env.PLATAFORMA_ENCABEZADO_IP,
  },
  destinoDeLogs,
  nivelDeLogs = 'error',
  alRegistrarRuta,
}: OpcionesApp): Promise<FastifyInstance> {
  const dependencias: Dependencias = { db, reloj };

  const app = Fastify({
    // Detrás de un proxy, request.ip sale de X-Forwarded-For (la IP del visitante)
    trustProxy: confiarEnProxy,
    // rewriteUrl es lo PRIMERO que Fastify ejecuta con cada petición (antes de
    // enrutarla y de escribir el log). Se usa para fijar la IP real del
    // visitante detrás de Vercel (ADR-23); la URL se devuelve sin cambios.
    rewriteUrl: (peticion) => {
      // TEMPORAL (diagnóstico en Render, se quita antes del PR): qué encabezados
      // de IP llegan de verdad. Nunca escribe el secreto, solo si es válido.
      if (process.env.DIAGNOSTICO_IP === '1' && !peticion.url?.startsWith('/api/v1/salud')) {
        const h = peticion.headers;
        const copia = { ...h };
        aplicarIpDelProxy(copia, proxyConSecreto);
        process.stdout.write(
          JSON.stringify({
            msg: 'DIAGNOSTICO_IP',
            url: peticion.url?.split('?')[0],
            socket: peticion.socket.remoteAddress,
            'x-forwarded-for': h['x-forwarded-for'],
            'x-real-ip': h['x-real-ip'],
            'cf-connecting-ip': h['cf-connecting-ip'],
            'true-client-ip': h['true-client-ip'],
            'x-vercel-forwarded-for': h['x-vercel-forwarded-for'],
            forwarded: h.forwarded,
            pulseraPresente: typeof h['x-proxy-secreto'] === 'string',
            ipElegida: copia['x-forwarded-for'],
          }) + '\n',
        );
      }
      aplicarIpDelProxy(peticion.headers, proxyConSecreto);
      return peticion.url ?? '/';
    },
    logger: {
      // Los errores se registran SIN datos personales (ver serializar-error.ts)
      // ...y las peticiones, sin la query de la URL (ver serializar-solicitud.ts)
      serializers: { err: serializarError, req: serializarSolicitud },
      ...(destinoDeLogs
        ? { level: nivelDeLogs, stream: destinoDeLogs }
        : {
            level: env.LOG_LEVEL,
            // En desarrollo, logs legibles y con colores; en producción, JSON
            // puro (más eficiente y fácil de procesar por las plataformas de logs).
            ...(env.NODE_ENV === 'development' && {
              transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss' } },
            }),
          }),
    },
  });

  if (alRegistrarRuta) app.addHook('onRoute', alRegistrarRuta);

  // Una respuesta 429 también debe llevar los encabezados CORS: si no, el
  // navegador no puede leer el mensaje y lo trata como "sin conexión". Se
  // cumple siempre: CORS es un gancho de TODA la app y el límite se engancha a
  // cada RUTA, y Fastify corre primero los de la app (lo verifica una prueba).
  await app.register(cors, { origin: env.CORS_ORIGINS });

  // Contratos: las "ventanillas" por las que los módulos se hablan. app.ts es
  // el único lugar que conoce a todos y los conecta.
  const contratos = {
    restaurante: crearRestauranteContract(dependencias),
    catalogo: crearCatalogoContract(dependencias),
    seguridad: crearSeguridadContract(dependencias),
  };

  // Límite de solicitudes (§5.1). Cada ruta puede fijar uno más estricto con
  // `config.rateLimit`. Como un torniquete: deja pasar a todos, pero no a la
  // misma persona 100 veces por minuto.
  //
  // ¿Quién es "la misma persona"? (ADR-22)
  //   - Con un pase de FIRMA válida: el usuario. En un restaurante, la caja,
  //     la cocina y los meseros salen por el mismo router (una sola IP): si
  //     contara por IP, se bloquearían entre ellos.
  //   - Sin pase, o con uno inventado: la IP, como siempre. Por eso se exige
  //     la firma: si bastara con "decir" quién eres, cada petición podría
  //     inventarse un usuario distinto y estrenar un cupo nuevo.
  await app.register(rateLimit, {
    global: true,
    keyGenerator: (request) => {
      const usuario = contratos.seguridad.idDeSolicitante(request);
      return usuario ? `usuario:${usuario}` : `ip:${request.ip}`;
    },
    max: env.LIMITE_GENERAL_POR_MINUTO,
    timeWindow: '1 minute',
    // El plugin LANZA lo que devuelve esta función: con ErrorDeAplicacion, el
    // manejador central responde con el formato estándar de errores.
    errorResponseBuilder: (_request, contexto) =>
      new ErrorDeAplicacion(
        429,
        'DEMASIADAS_SOLICITUDES',
        `Hiciste demasiadas solicitudes seguidas. Intenta de nuevo en ${Math.ceil(contexto.ttl / 1000)} segundos.`,
      ),
  });

  registrarManejoDeErrores(app);

  // La API solo habla JSON. Fastify trae de fábrica un lector de text/plain:
  // se quita porque es el tipo que un formulario HTML de OTRO sitio puede
  // enviar sin permiso del navegador (CSRF). Ahora responde 415. Es una capa
  // extra: la cookie SameSite=Strict ya no viaja desde otros sitios.
  app.removeContentTypeParser('text/plain');

  // Infraestructura
  registrarRutaSalud(app, db);

  // Módulos de negocio. Seguridad va primero: registra cookies y JWT, que
  // usan los guardias de las rutas administrativas de los demás.
  await registrarModuloSeguridad(app, dependencias, contratos);
  registrarModuloRestaurante(app, dependencias, contratos);
  registrarModuloCatalogo(app, dependencias, contratos);
  registrarModuloPedidos(app, dependencias, contratos);

  return app;
}
