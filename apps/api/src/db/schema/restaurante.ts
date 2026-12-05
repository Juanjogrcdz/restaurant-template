/**
 * Módulo RESTAURANTE — dueño de: configuracion_restaurante, horarios.
 * Ningún otro módulo puede consultar estas tablas (ver ESPECIFICACION.md §2.2).
 */
import { sql } from 'drizzle-orm';
import { boolean, check, pgTable, serial, smallint, text, varchar } from 'drizzle-orm/pg-core';
import { marcaDeTiempo } from './_utilidades';

const REGEX_HORA = '^([01][0-9]|2[0-3]):[0-5][0-9]$';
const REGEX_COLOR_HEX = '^#[0-9A-Fa-f]{6}$';

export const configuracionRestaurante = pgTable(
  'configuracion_restaurante',
  {
    id: serial().primaryKey(),
    nombreComercial: varchar({ length: 120 }).notNull(),
    eslogan: varchar({ length: 255 }),
    telefonoWhatsapp: varchar({ length: 25 }).notNull(),
    direccionTexto: varchar({ length: 255 }).notNull(),
    urlGoogleMaps: text(),
    colorPrimarioHex: varchar({ length: 7 }).notNull().default('#EA580C'),
    colorAcentoHex: varchar({ length: 7 }).notNull().default('#1E293B'),
    monedaCodigo: varchar({ length: 5 }).notNull().default('COP'),
    zonaHoraria: varchar({ length: 50 }).notNull().default('America/Bogota'),
    // Etiqueta BCP 47 (es-CO, en-US, es-MX): cómo se escriben precios y números
    formatoRegional: varchar({ length: 35 }).notNull().default('es-CO'),
    actualizadoEn: marcaDeTiempo().$onUpdate(() => new Date()),
  },
  (t) => [
    // Single-tenant: solo puede existir UNA fila de configuración (la de id = 1)
    check('configuracion_fila_unica', sql`${t.id} = 1`),
    // Formato internacional sin "+": solo dígitos (ej. 573001234567)
    check('configuracion_telefono_valido', sql`${t.telefonoWhatsapp} ~ '^[0-9]{8,15}$'`),
    check(
      'configuracion_color_primario_valido',
      sql`${t.colorPrimarioHex} ~ ${sql.raw(`'${REGEX_COLOR_HEX}'`)}`,
    ),
    check(
      'configuracion_color_acento_valido',
      sql`${t.colorAcentoHex} ~ ${sql.raw(`'${REGEX_COLOR_HEX}'`)}`,
    ),
    // Código de moneda ISO 4217: tres letras mayúsculas (COP, USD, EUR)
    check('configuracion_moneda_valida', sql`${t.monedaCodigo} ~ '^[A-Z]{3}$'`),
    // Forma básica de una etiqueta BCP 47: idioma en minúsculas + subetiquetas (es-CO, es-419)
    check(
      'configuracion_formato_regional_valido',
      sql`${t.formatoRegional} ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'`,
    ),
  ],
);

export const horarios = pgTable(
  'horarios',
  {
    id: serial().primaryKey(),
    // 0 = domingo ... 6 = sábado (misma convención que Date.getDay() de JavaScript)
    diaSemana: smallint().notNull().unique('horarios_dia_semana_unico'),
    horaApertura: varchar({ length: 5 }).notNull(),
    horaCierre: varchar({ length: 5 }).notNull(),
    cerrado: boolean().notNull().default(false),
  },
  (t) => [
    check('horarios_dia_valido', sql`${t.diaSemana} between 0 and 6`),
    check('horarios_apertura_valida', sql`${t.horaApertura} ~ ${sql.raw(`'${REGEX_HORA}'`)}`),
    check('horarios_cierre_valido', sql`${t.horaCierre} ~ ${sql.raw(`'${REGEX_HORA}'`)}`),
    // Nota: hora_cierre <= hora_apertura es VÁLIDO y significa que el turno
    // cruza la medianoche (ej. 18:00 a 02:00). Ver ESPECIFICACION.md §4.1.
  ],
);
