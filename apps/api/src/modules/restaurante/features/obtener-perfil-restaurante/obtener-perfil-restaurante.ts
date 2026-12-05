/**
 * SLICE #1 — obtener-perfil-restaurante
 * GET /api/v1/restaurante (público)
 *
 * Devuelve la configuración del restaurante, sus horarios y si está abierto
 * en este momento. Es un slice de LECTURA: sin capas extra, la consulta y la
 * respuesta viven juntas aquí (ver ESPECIFICACION.md §2.1).
 */
import type { PerfilRestaurante } from '@restaurante/shared';
import type { FastifyInstance } from 'fastify';
import type { Dependencias } from '../../../../shared/dependencias';
import { leerConfiguracion, leerHorarios } from '../../consultas';
import { estaAbierto } from '../../domain/horario';

export async function obtenerPerfilRestaurante({
  db,
  reloj,
}: Dependencias): Promise<PerfilRestaurante> {
  const [configuracion, turnos] = await Promise.all([leerConfiguracion(db), leerHorarios(db)]);

  return {
    nombreComercial: configuracion.nombreComercial,
    eslogan: configuracion.eslogan,
    telefonoWhatsapp: configuracion.telefonoWhatsapp,
    direccionTexto: configuracion.direccionTexto,
    urlGoogleMaps: configuracion.urlGoogleMaps,
    colorPrimarioHex: configuracion.colorPrimarioHex,
    colorAcentoHex: configuracion.colorAcentoHex,
    monedaCodigo: configuracion.monedaCodigo,
    zonaHoraria: configuracion.zonaHoraria,
    formatoRegional: configuracion.formatoRegional,
    horarios: turnos,
    abiertoAhora: estaAbierto(turnos, reloj(), configuracion.zonaHoraria),
  };
}

export function registrarObtenerPerfilRestaurante(
  app: FastifyInstance,
  dependencias: Dependencias,
): void {
  app.get('/api/v1/restaurante', () => obtenerPerfilRestaurante(dependencias));
}
