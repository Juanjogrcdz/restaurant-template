import { z } from 'zod';
import { colorHexSchema, horaSchema } from './comunes';

/**
 * CONTRATO HTTP de GET /api/v1/restaurante.
 *
 * Lo usan los dos lados:
 *  - la API, en sus pruebas, para garantizar que responde exactamente esto;
 *  - la web, para validar en tiempo de ejecución lo que recibe.
 * Si alguien cambia la respuesta sin actualizar el esquema, falla una prueba.
 */
export const turnoSchema = z.object({
  /** 0 = domingo ... 6 = sábado */
  diaSemana: z.number().int().min(0).max(6),
  horaApertura: horaSchema,
  horaCierre: horaSchema,
  cerrado: z.boolean(),
});

export const perfilRestauranteSchema = z.object({
  nombreComercial: z.string().min(1),
  eslogan: z.string().nullable(),
  telefonoWhatsapp: z.string().regex(/^\d{8,15}$/),
  direccionTexto: z.string().min(1),
  urlGoogleMaps: z.url().nullable(),
  colorPrimarioHex: colorHexSchema,
  colorAcentoHex: colorHexSchema,
  /** Código ISO 4217 (COP, USD, EUR...) */
  monedaCodigo: z.string().length(3),
  /** Identificador IANA (America/Bogota, Europe/Madrid...) */
  zonaHoraria: z.string().min(1),
  /** Los 7 días de la semana, ordenados de domingo (0) a sábado (6). */
  horarios: z.array(turnoSchema),
  /** Calculado en el servidor, en la zona horaria del restaurante. */
  abiertoAhora: z.boolean(),
});

export type Turno = z.infer<typeof turnoSchema>;
export type PerfilRestaurante = z.infer<typeof perfilRestauranteSchema>;
