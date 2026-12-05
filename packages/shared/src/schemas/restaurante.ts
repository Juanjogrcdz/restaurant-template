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
/**
 * Etiqueta regional BCP 47 (es-CO, en-US, es-419). Dos filtros:
 *  1. la forma corta habitual (misma regex que el CHECK de la base de datos);
 *  2. que el motor de JavaScript la entienda (Intl).
 * Solo con Intl no basta: el estándar acepta "Colombia" como un idioma de 8 letras.
 */
export const formatoRegionalSchema = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'Formato regional inválido (ejemplo: es-CO)')
  .refine((valor) => {
    try {
      return Intl.getCanonicalLocales(valor).length === 1;
    } catch {
      return false;
    }
  }, 'Formato regional inválido (ejemplo: es-CO)');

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
  /**
   * Etiqueta BCP 47 (es-CO, en-US...): cómo se escriben los precios. Es la del
   * RESTAURANTE, no la del visitante: el precio se lee como en el país donde se cobra.
   */
  formatoRegional: formatoRegionalSchema,
  /** Los 7 días de la semana, ordenados de domingo (0) a sábado (6). */
  horarios: z.array(turnoSchema),
  /** Calculado en el servidor, en la zona horaria del restaurante. */
  abiertoAhora: z.boolean(),
});

export type Turno = z.infer<typeof turnoSchema>;
export type PerfilRestaurante = z.infer<typeof perfilRestauranteSchema>;
