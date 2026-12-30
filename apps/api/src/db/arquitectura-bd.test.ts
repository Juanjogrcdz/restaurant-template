/**
 * Pruebas de ARQUITECTURA sobre la base de datos real (fitness functions).
 *
 * Consultan el catálogo interno de PostgreSQL (pg_constraint, pg_index) para
 * verificar que las reglas de la especificación se cumplen en la base de datos
 * migrada, no solo en el código. Requieren PostgreSQL con las migraciones
 * aplicadas (pnpm db:migrate).
 */
import { sql } from 'drizzle-orm';
import { getTableName, type Table } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { cerrarConexion, db } from '../shared/db/cliente';
import * as esquemaCatalogo from './schema/catalogo';
import * as esquemaMesas from './schema/mesas';
import * as esquemaPedidos from './schema/pedidos';
import * as esquemaRestaurante from './schema/restaurante';
import * as esquemaSeguridad from './schema/seguridad';

/** Dueño de cada tabla, derivado de los archivos de esquema de cada módulo. */
function tablasDe(esquema: Record<string, unknown>): string[] {
  return Object.values(esquema)
    .filter(
      (valor): valor is Table => typeof valor === 'object' && valor !== null && 'getSQL' in valor,
    )
    .map((tabla) => getTableName(tabla));
}

const DUENO_DE_TABLA = new Map<string, string>([
  ...tablasDe(esquemaRestaurante).map((t) => [t, 'restaurante'] as const),
  ...tablasDe(esquemaSeguridad).map((t) => [t, 'seguridad'] as const),
  ...tablasDe(esquemaCatalogo).map((t) => [t, 'catalogo'] as const),
  ...tablasDe(esquemaPedidos).map((t) => [t, 'pedidos'] as const),
  ...tablasDe(esquemaMesas).map((t) => [t, 'mesas'] as const),
]);

interface FilaFk extends Record<string, unknown> {
  tabla: string;
  columna: string;
  referencia: string;
}

const llavesForaneas = () =>
  db.execute<FilaFk>(sql`
    select c.conrelid::regclass::text as tabla,
           a.attname                  as columna,
           c.confrelid::regclass::text as referencia
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
  `);

afterAll(async () => {
  await cerrarConexion();
});

describe('arquitectura de la base de datos', () => {
  it('conoce al dueño de las 13 tablas del modelo', () => {
    expect(DUENO_DE_TABLA.size).toBe(13);
  });

  it('no tiene llaves foráneas entre módulos distintos (ADR-03)', async () => {
    const fks = await llavesForaneas();

    const cruzadas = fks
      .filter((fk) => DUENO_DE_TABLA.get(fk.tabla) !== DUENO_DE_TABLA.get(fk.referencia))
      .map((fk) => `${fk.tabla}.${fk.columna} → ${fk.referencia}`);

    expect(fks.length).toBeGreaterThan(0);
    expect(cruzadas).toEqual([]);
  });

  it('tiene un índice para cada llave foránea', async () => {
    const sinIndice = await db.execute<{ fk: string }>(sql`
      select c.conrelid::regclass || '.' || a.attname as fk
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
        and not exists (
          select 1 from pg_index i
          where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
        )
    `);

    expect(sinIndice.map((fila) => fila.fk)).toEqual([]);
  });

  it('guarda el dinero como NUMERIC y las fechas como TIMESTAMPTZ (ADR-04, ADR-09)', async () => {
    const columnas = await db.execute<{ columna: string; tipo: string }>(sql`
      select table_name || '.' || column_name as columna, data_type as tipo
      from information_schema.columns
      where table_schema = 'public'
        and (column_name like 'precio%' or column_name like 'total%'
             or column_name like '%precio_unitario%' or column_name like '%\_en' escape '\')
    `);

    const incorrectas = columnas
      .filter((c) =>
        c.columna.endsWith('_en') ? c.tipo !== 'timestamp with time zone' : c.tipo !== 'numeric',
      )
      .map((c) => `${c.columna} es ${c.tipo}`);

    expect(columnas.length).toBeGreaterThan(0);
    expect(incorrectas).toEqual([]);
  });
});
