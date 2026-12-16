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

// ─── Edición del perfil en el panel (slice #2) ──────────────────────────────

const sinCaracteresDeControl = /^[^\p{Cc}\p{Cf}]*$/u;

function textoSchema(maximo: number) {
  return z
    .string()
    .trim()
    .min(1, 'Este campo es obligatorio')
    .max(maximo, `Máximo ${maximo} caracteres`)
    .regex(sinCaracteresDeControl, 'Tiene caracteres no permitidos');
}

/** Ausente, "" o solo espacios equivalen a "sin valor" (null). */
function opcional<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (valor) =>
      valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
    schema.nullable(),
  );
}

/**
 * WhatsApp en formato internacional SIN "+" (lo que pide wa.me). Se perdonan
 * los adornos con que la gente suele escribirlo: "+57 300-123 4567" → "573001234567".
 */
export const telefonoWhatsappSchema = z
  .string()
  .transform((valor) => valor.replace(/[\s+\-().]/g, ''))
  .pipe(
    z
      .string()
      .regex(/^\d{8,15}$/, 'Escribe el número con indicativo del país (ej. 57 300 123 4567)'),
  );

/**
 * Zona horaria IANA (America/Bogota). Se guarda el nombre CANÓNICO que da
 * Intl ("america/bogota" → "America/Bogota", "US/Eastern" → "America/New_York").
 * No se aceptan desfases fijos como "+05:00": no siguen los cambios de horario
 * de verano, y el cálculo de abierto/cerrado quedaría mal medio año.
 */
export const zonaHorariaSchema = z
  .string()
  .trim()
  .max(50)
  .regex(/^[A-Za-z][A-Za-z0-9_+\-/]*$/, 'Usa una zona IANA (ejemplo: America/Bogota)')
  .transform((zona, contexto) => {
    try {
      return new Intl.DateTimeFormat('en-US', { timeZone: zona }).resolvedOptions().timeZone;
    } catch {
      contexto.addIssue({ code: 'custom', message: 'Zona horaria desconocida' });
      return z.NEVER;
    }
  });

/** Código ISO 4217 que el motor de JavaScript sabe formatear (COP, USD, EUR...). */
export const monedaSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (codigo) => /^[A-Z]{3}$/.test(codigo) && Intl.supportedValuesOf('currency').includes(codigo),
    'Moneda desconocida (ejemplo: COP)',
  );

/**
 * Los 7 días, cada uno exactamente una vez. Si la hora de cierre es menor o
 * IGUAL a la de apertura, el turno cruza la medianoche (igual = 24 horas).
 */
export const horariosEntradaSchema = z
  .array(turnoSchema)
  .length(7, 'Deben venir los 7 días de la semana')
  .refine(
    (turnos) => new Set(turnos.map((turno) => turno.diaSemana)).size === 7,
    'Cada día de la semana debe aparecer una sola vez',
  )
  .transform((turnos) => turnos.toSorted((a, b) => a.diaSemana - b.diaSemana));

/** CONTRATO HTTP del cuerpo de PUT /api/v1/admin/restaurante (reemplazo completo). */
export const perfilEntradaSchema = z.object({
  nombreComercial: textoSchema(120),
  eslogan: opcional(textoSchema(255)),
  telefonoWhatsapp: telefonoWhatsappSchema,
  direccionTexto: textoSchema(255),
  urlGoogleMaps: opcional(
    z
      .url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'Usa un enlace https válido' })
      .max(2000),
  ),
  colorPrimarioHex: colorHexSchema.transform((color) => color.toUpperCase()),
  colorAcentoHex: colorHexSchema.transform((color) => color.toUpperCase()),
  monedaCodigo: monedaSchema,
  zonaHoraria: zonaHorariaSchema,
  formatoRegional: formatoRegionalSchema,
  horarios: horariosEntradaSchema,
});

export type PerfilEntrada = z.input<typeof perfilEntradaSchema>;
export type PerfilValidado = z.output<typeof perfilEntradaSchema>;
