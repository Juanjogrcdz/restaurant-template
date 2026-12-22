/**
 * IP DEL VISITANTE EN PRODUCCIÓN (ADR-23).
 *
 * El camino real, visto en los logs de Render:
 *
 *   visitante → [Vercel] → Cloudflare → balanceador de Render → proxy local
 *   (127.0.0.1) → API
 *
 * Cloudflare protege a Render y tiene miles de IPs. Leyendo X-Forwarded-For
 * con TRUST_PROXY, la API se quedaba con la de Cloudflare: cada petición
 * parecía de alguien distinto y el límite de intentos de login no servía.
 *
 * Por eso la IP se toma de encabezados que pone alguien en quien confiamos,
 * nunca el visitante:
 *
 *   1. Por Vercel: Vercel le pone a cada petición una "pulsera"
 *      (x-proxy-secreto) que solo él conoce, y la IP del visitante en
 *      PROXY_ENCABEZADO_IP (x-vercel-forwarded-for). Solo con la pulsera
 *      auténtica se cree ese dato.
 *   2. Directo a la API: la IP que anotó la plataforma en
 *      PLATAFORMA_ENCABEZADO_IP (cf-connecting-ip). Cloudflare lo escribe y
 *      RECHAZA (403) las peticiones que lo traen inventado.
 *
 * Sin ninguno de los dos (local, Docker), se calcula como siempre con
 * TRUST_PROXY. La IP elegida reemplaza X-Forwarded-For: Fastify calcula
 * request.ip con ese encabezado, así que límites y logs usan la IP real.
 * Requiere que TRUST_PROXY confíe en el proxy local (loopback).
 *
 * Se aplica en la petición CRUDA, antes de que Fastify escriba el log
 * "incoming request" (un gancho onRequest llega tarde; lo atrapa una prueba).
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { IncomingHttpHeaders } from 'node:http';

export const ENCABEZADO_SECRETO_PROXY = 'x-proxy-secreto';

export interface ProxyConSecreto {
  /** Vacío = desactivado. */
  secreto: string;
  /** Encabezado donde el proxy pone la IP real del visitante. */
  encabezadoIp: string;
  /** Encabezado donde la plataforma pone la IP de quien conecta. Vacío = no hay. */
  encabezadoPlataforma?: string;
}

/** Compara sin filtrar por el tiempo de respuesta cuántos caracteres coinciden. */
function mismoSecreto(recibido: string, esperado: string): boolean {
  const resumen = (texto: string) => createHash('sha256').update(texto).digest();
  return timingSafeEqual(resumen(recibido), resumen(esperado));
}

/** La primera IP válida del encabezado (algunos proxies mandan "cliente, proxy1"). */
function primeraIp(valor: string | string[] | undefined): string | undefined {
  const ip = typeof valor === 'string' ? valor.split(',')[0]?.trim() : undefined;
  return ip && isIP(ip) !== 0 ? ip : undefined;
}

export function aplicarIpDelProxy(
  encabezados: IncomingHttpHeaders,
  { secreto, encabezadoIp, encabezadoPlataforma = '' }: ProxyConSecreto,
) {
  const pulsera = encabezados[ENCABEZADO_SECRETO_PROXY];
  // El secreto no sigue de largo: ninguna parte de la app (ni un log) lo ve
  delete encabezados[ENCABEZADO_SECRETO_PROXY];
  const conPulsera =
    secreto !== '' && typeof pulsera === 'string' && mismoSecreto(pulsera, secreto);

  const ip =
    (conPulsera ? primeraIp(encabezados[encabezadoIp]) : undefined) ??
    (encabezadoPlataforma ? primeraIp(encabezados[encabezadoPlataforma]) : undefined);
  if (ip) encabezados['x-forwarded-for'] = ip;
}
