/**
 * IP DEL VISITANTE DETRÁS DEL PROXY DE VERCEL (ADR-23).
 *
 * El problema: Vercel reenvía /api/* a la API desde IPs suyas, que cambian y
 * no se pueden poner en TRUST_PROXY. Sin esto, TODOS los visitantes se verían
 * con las pocas IP de Vercel y compartirían los límites de solicitudes: cinco
 * intentos de login fallidos de cualquiera bloquearían a la dueña.
 *
 * La solución, como la pulsera de un evento: Vercel le pone a cada petición
 * que reenvía una "pulsera" (x-proxy-secreto) que solo él conoce. Si la
 * pulsera es auténtica, la API le cree el dato de la IP real que Vercel
 * agrega; si no la trae (alguien llamó DIRECTO a la API inventando
 * encabezados), se ignora y la IP se calcula como siempre (TRUST_PROXY).
 *
 * Cómo: si la pulsera es válida, se reemplaza X-Forwarded-For por SOLO esa
 * IP. Fastify calcula request.ip leyendo ese encabezado cada vez, así que
 * todo lo que viene después (límites, logs) usa la IP real. Requiere que
 * TRUST_PROXY confíe en el proxy de la plataforma que conecta con la API.
 *
 * Se aplica en la petición CRUDA, antes de que Fastify escriba el log
 * "incoming request" (un gancho onRequest llega tarde: el log ya tendría la
 * IP de Vercel; lo atrapa una prueba).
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
}

/** Compara sin filtrar por el tiempo de respuesta cuántos caracteres coinciden. */
function mismoSecreto(recibido: string, esperado: string): boolean {
  const resumen = (texto: string) => createHash('sha256').update(texto).digest();
  return timingSafeEqual(resumen(recibido), resumen(esperado));
}

export function aplicarIpDelProxy(
  encabezados: IncomingHttpHeaders,
  { secreto, encabezadoIp }: ProxyConSecreto,
) {
  const pulsera = encabezados[ENCABEZADO_SECRETO_PROXY];
  // El secreto no sigue de largo: ninguna parte de la app (ni un log) lo ve
  delete encabezados[ENCABEZADO_SECRETO_PROXY];
  if (!secreto || typeof pulsera !== 'string' || !mismoSecreto(pulsera, secreto)) return;

  const valor = encabezados[encabezadoIp];
  // Algunos proxies mandan una lista "cliente, proxy1": la primera es la del visitante
  const ip = typeof valor === 'string' ? valor.split(',')[0]?.trim() : undefined;
  if (!ip || isIP(ip) === 0) return;
  encabezados['x-forwarded-for'] = ip;
}
