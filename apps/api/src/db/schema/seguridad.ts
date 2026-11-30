/**
 * Módulo SEGURIDAD — dueño de: usuarios_admin.
 */
import { ROLES_ADMIN, type RolAdmin } from '@restaurante/shared';
import { sql } from 'drizzle-orm';
import { check, pgTable, text, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { listaSql, marcaDeTiempo } from './_utilidades';

export const usuariosAdmin = pgTable(
  'usuarios_admin',
  {
    id: uuid().primaryKey().defaultRandom(),
    email: varchar({ length: 150 }).notNull(),
    // Nunca la contraseña: solo su hash (bcrypt/argon2), generado en la Fase 3
    passwordHash: text().notNull(),
    rol: varchar({ length: 20 }).$type<RolAdmin>().notNull().default('ADMIN'),
    creadoEn: marcaDeTiempo(),
  },
  (t) => [
    // Único SIN distinguir mayúsculas: "Ana@x.com" y "ana@x.com" son el mismo usuario.
    // Un UNIQUE normal sí los consideraría distintos.
    uniqueIndex('usuarios_admin_email_unico').on(sql`lower(${t.email})`),
    check('usuarios_admin_rol_valido', sql`${t.rol} in ${listaSql(ROLES_ADMIN)}`),
  ],
);
