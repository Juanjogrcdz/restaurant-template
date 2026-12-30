import { z } from 'zod';
import { ESTADOS_MESA, ESTADOS_RESERVA, TIPOS_UNIDAD } from '../types/enums';
import { horaSchema, telefonoSchema } from './comunes';

/**
 * CONTRATOS HTTP del módulo mesas (docs/ESPECIFICACION_APP.md §3).
 *
 * Una mesa tiene un APODO que pone el restaurante ("M2", "Terraza 1") y una
 * CAPACIDAD. Varias mesas juntas forman una UNIÓN, que funciona como una sola
 * y tiene el estado de todas. Una mesa suelta o una unión es una "unidad de
 * servicio": lo que se ve en el tablero del salón.
 */

/** Mayor valor de un INTEGER de PostgreSQL (columna SERIAL). */
const MAXIMO_INTEGER = 2_147_483_647;
const idSerialSchema = z.number().int().positive().max(MAXIMO_INTEGER);

/** Sin caracteres de control (tabuladores, saltos de línea…), como los nombres del catálogo. */
const sinCaracteresDeControl = /^[^\p{Cc}\p{Cf}]*$/u;

export const LIMITES_MESA = {
  maxApodo: 30,
  minCapacidad: 1,
  maxCapacidad: 30,
  /** Más mesas que esto en una sola unión no tiene sentido en un salón real. */
  maxMesasPorUnion: 20,
} as const;

// ─── Gestionar mesas (#14, solo ADMIN) ──────────────────────────────────────

/** Cuerpo de POST /admin/mesas y PUT /admin/mesas/:id */
export const mesaEntradaSchema = z
  .object({
    apodo: z
      .string()
      .trim()
      .min(1, 'Escribe un apodo para la mesa')
      .max(LIMITES_MESA.maxApodo, `Máximo ${LIMITES_MESA.maxApodo} caracteres`)
      .regex(sinCaracteresDeControl, 'El apodo tiene caracteres no permitidos'),
    capacidad: z
      .number('Escribe cuántas personas caben')
      .int('La capacidad es un número entero')
      .min(LIMITES_MESA.minCapacidad, 'Al menos 1 persona')
      .max(LIMITES_MESA.maxCapacidad, `Máximo ${LIMITES_MESA.maxCapacidad} personas`),
    /** false = retirada: no aparece en el salón ni se puede usar. No se borra. */
    activa: z.boolean().default(true),
  })
  .strict();

/** Cuerpo de PUT /admin/mesas/orden: TODOS los ids, en el orden del salón. */
export const ordenMesasSchema = z
  .object({
    ids: z
      .array(idSerialSchema)
      .min(1)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, 'Hay mesas repetidas'),
  })
  .strict();

/** Una mesa como la ve el ADMIN al gestionarlas. */
export const mesaAdminSchema = z.object({
  id: z.number().int(),
  apodo: z.string(),
  capacidad: z.number().int(),
  ordenVisual: z.number().int(),
  activa: z.boolean(),
  /** Estado de la mesa SUELTA. Si está unida, manda el de su unión. */
  estado: z.enum(ESTADOS_MESA),
  unionId: z.number().int().nullable(),
});

// ─── Ver el salón (#15) ─────────────────────────────────────────────────────

export const mesaDeUnidadSchema = z.object({
  id: z.number().int(),
  apodo: z.string(),
  capacidad: z.number().int(),
});

/**
 * Una unidad de servicio: una mesa suelta (`MESA`, con el id de la mesa) o una
 * unión (`UNION`, con el id de la unión). El nombre y la capacidad de una unión
 * se CALCULAN de sus mesas ("M2-M4", 4 + 2 = 6): no se guardan, así nunca se
 * desincronizan.
 */
export const unidadDeServicioSchema = z.object({
  tipo: z.enum(TIPOS_UNIDAD),
  id: z.number().int(),
  nombre: z.string(),
  capacidad: z.number().int(),
  estado: z.enum(ESTADOS_MESA),
  mesas: z.array(mesaDeUnidadSchema).min(1),
});

// ─── Cambiar estado (#16) ───────────────────────────────────────────────────

/**
 * Cuerpo de PATCH /admin/mesas/:id/estado y /admin/uniones/:id/estado.
 * `desde` es el estado que la persona VEÍA: si otro dispositivo lo cambió
 * mientras tanto, la API responde 409 MESA_DESACTUALIZADA (ADR-20).
 */
export const cambioEstadoMesaSchema = z
  .object({
    desde: z.enum(ESTADOS_MESA, 'Estado de origen inválido'),
    estado: z.enum(ESTADOS_MESA, 'Estado de destino inválido'),
  })
  .strict()
  .refine((c) => c.desde !== c.estado, {
    error: 'El estado nuevo debe ser distinto del actual',
    path: ['estado'],
  });

// ─── Unir (#17) ─────────────────────────────────────────────────────────────

/** Cuerpo de POST /admin/uniones */
export const unionEntradaSchema = z
  .object({
    mesaIds: z
      .array(idSerialSchema)
      .min(2, 'Una unión necesita al menos 2 mesas')
      .max(LIMITES_MESA.maxMesasPorUnion, `Máximo ${LIMITES_MESA.maxMesasPorUnion} mesas`)
      .refine((ids) => new Set(ids).size === ids.length, 'Hay mesas repetidas'),
  })
  .strict();

// ─── Reservas (#18) ─────────────────────────────────────────────────────────

/**
 * Día del calendario "AAAA-MM-DD", que exista de verdad (rechaza 2026-02-30).
 * Es un día en la zona horaria del RESTAURANTE, no del dispositivo.
 */
export const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato esperado AAAA-MM-DD')
  .refine((fecha) => {
    const dia = new Date(`${fecha}T00:00:00Z`);
    return !Number.isNaN(dia.getTime()) && dia.toISOString().startsWith(fecha);
  }, 'Esa fecha no existe');

/** Texto opcional: ausente, "" o solo espacios equivalen a "sin valor" (null). */
function opcional<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (valor) =>
      valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
    schema.nullable(),
  );
}

export const LIMITES_RESERVA = {
  maxNombre: 100,
  maxNotas: 255,
  maxPersonas: 200,
} as const;

/**
 * Cuerpo de POST /admin/reservas y PUT /admin/reservas/:id.
 *
 * La fecha y la hora se escriben como las dice el cliente por teléfono
 * ("el 31 a las 7:30") y el SERVIDOR las convierte con la zona horaria del
 * restaurante. Así no importa si la tableta tiene mal configurada su zona.
 */
export const reservaEntradaSchema = z
  .object({
    nombreCliente: z
      .string()
      .trim()
      .min(2, 'Escribe el nombre de quien reserva')
      .max(LIMITES_RESERVA.maxNombre)
      .regex(sinCaracteresDeControl, 'El nombre tiene caracteres no permitidos'),
    telefonoContacto: opcional(telefonoSchema('Escribe el teléfono')),
    fecha: fechaSchema,
    hora: horaSchema,
    personas: z
      .number('Escribe cuántas personas vienen')
      .int('Las personas son un número entero')
      .min(1, 'Al menos 1 persona')
      .max(LIMITES_RESERVA.maxPersonas, `Máximo ${LIMITES_RESERVA.maxPersonas} personas`),
    notas: opcional(z.string().trim().max(LIMITES_RESERVA.maxNotas)),
    /** Las mesas que se le apartan. Si son varias, se unen al apartarlas o al llegar. */
    mesaIds: z
      .array(idSerialSchema)
      .min(1, 'Asigna al menos una mesa')
      .max(LIMITES_MESA.maxMesasPorUnion, `Máximo ${LIMITES_MESA.maxMesasPorUnion} mesas`)
      .refine((ids) => new Set(ids).size === ids.length, 'Hay mesas repetidas'),
  })
  .strict();

/** Cuerpo de PATCH /admin/reservas/:id/estado. Solo se sale de PENDIENTE. */
export const cambioEstadoReservaSchema = z
  .object({
    estado: z.enum(['LLEGO', 'NO_LLEGO', 'CANCELADA'], 'Estado inválido'),
  })
  .strict();

/** Parámetros de GET /admin/reservas?dia=AAAA-MM-DD (sin día: hoy, en la zona del restaurante). */
export const agendaParametrosSchema = z.object({ dia: fechaSchema.optional() }).strict();

export const reservaSchema = z.object({
  id: z.uuid(),
  nombreCliente: z.string(),
  telefonoContacto: z.string().nullable(),
  /** Día y hora en la zona del restaurante, como se anotaron. */
  fecha: z.string(),
  hora: z.string(),
  /** El instante exacto (ISO 8601), para ordenar y calcular. */
  fechaHora: z.iso.datetime({ offset: true }),
  personas: z.number().int(),
  notas: z.string().nullable(),
  estado: z.enum(ESTADOS_RESERVA),
  mesas: z.array(mesaDeUnidadSchema),
  /** Pendiente y por empezar (o recién empezada): la agenda la resalta (ADR-29). */
  esProxima: z.boolean(),
});

export const CODIGOS_ADVERTENCIA = ['CAPACIDAD_INSUFICIENTE', 'CRUCE_DE_RESERVAS'] as const;

/** Un aviso que NO bloquea: la reserva se guardó, pero conviene revisarla. */
export const advertenciaSchema = z.object({
  codigo: z.enum(CODIGOS_ADVERTENCIA),
  mensaje: z.string(),
});

/** Respuesta al crear o editar una reserva. */
export const reservaGuardadaSchema = z.object({
  reserva: reservaSchema,
  advertencias: z.array(advertenciaSchema),
});

/** Respuesta de GET /admin/reservas: la agenda de un día. */
export const agendaSchema = z.object({
  dia: z.string(),
  reservas: z.array(reservaSchema),
});

// ─── El salón completo (#15) ────────────────────────────────────────────────

/**
 * Respuesta de GET /admin/salon: la "foto" del salón (unidades en el orden del
 * salón) y las reservas PENDIENTES de hoy, para tenerlas a la vista.
 */
export const salonSchema = z.object({
  unidades: z.array(unidadDeServicioSchema),
  reservasDeHoy: z.array(reservaSchema),
});

export type MesaEntrada = z.input<typeof mesaEntradaSchema>;
export type OrdenMesas = z.infer<typeof ordenMesasSchema>;
export type MesaAdmin = z.infer<typeof mesaAdminSchema>;
export type MesaDeUnidad = z.infer<typeof mesaDeUnidadSchema>;
export type UnidadDeServicio = z.infer<typeof unidadDeServicioSchema>;
export type Salon = z.infer<typeof salonSchema>;
export type CambioEstadoMesa = z.infer<typeof cambioEstadoMesaSchema>;
export type UnionEntrada = z.infer<typeof unionEntradaSchema>;
export type ReservaEntrada = z.input<typeof reservaEntradaSchema>;
export type CambioEstadoReserva = z.infer<typeof cambioEstadoReservaSchema>;
export type Reserva = z.infer<typeof reservaSchema>;
export type Advertencia = z.infer<typeof advertenciaSchema>;
export type ReservaGuardada = z.infer<typeof reservaGuardadaSchema>;
export type Agenda = z.infer<typeof agendaSchema>;
