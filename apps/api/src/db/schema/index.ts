/**
 * Índice de TODAS las tablas. Solo lo usan las herramientas de infraestructura
 * (drizzle-kit para generar migraciones y el seed).
 *
 * Regla de frontera: el código de un módulo importa ÚNICAMENTE el archivo de su
 * propio esquema (ej. modules/pedidos solo importa schema/pedidos), nunca este
 * índice ni el esquema de otro módulo.
 */
export * from './catalogo';
export * from './mesas';
export * from './pedidos';
export * from './restaurante';
export * from './seguridad';
