/**
 * Módulo SEGURIDAD — dueño de: usuarios_admin.
 */
import { ROLES_ADMIN, type RolAdmin } from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { listaSql, marcaDeTiempo } from './_utilidades';

export const usuariosAdmin = pgTable(
  'usuarios_admin',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: varchar({ length: 150 }).notNull(),
    // Nunca la contraseña: solo su hash (bcrypt/argon2), generado en la Fase 3
    passwordHash: text().notNull(),
    rol: varchar({ length: 20 }).$type<RolAdmin>().notNull().default('ADMIN'),
    // false = cuenta desactivada (empleado que ya no trabaja aquí): no puede
    // iniciar sesión y sus pases dejan de servir en la siguiente petición
    activo: boolean().notNull().default(true),
    // Número de "edición" de los pases. Cada pase lleva el número con el que
    // se emitió; "Cerrar sesión en todos los dispositivos" lo sube en 1 y
    // todos los pases anteriores quedan inválidos (como cambiar la cerradura)
    versionSesion: integer().notNull().default(0),
    creadoEn: marcaDeTiempo(),
  },
  (t) => [
    // Único SIN distinguir mayúsculas: "Ana@x.com" y "ana@x.com" son el mismo usuario.
    // Un UNIQUE normal sí los consideraría distintos.
    uniqueIndex('usuarios_admin_email_unico').on(sql`lower(${t.email})`),
    check('usuarios_admin_rol_valido', sql`${t.rol} in ${listaSql(ROLES_ADMIN)}`),
  ],
);
