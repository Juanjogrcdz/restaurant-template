import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { listaSql } from './_utilidades';

const dialecto = new PgDialect();
const aTexto = (valores: readonly string[]) => dialecto.sqlToQuery(listaSql(valores)).sql;

describe('listaSql', () => {
  it('genera una lista SQL entre paréntesis', () => {
    expect(aTexto(['RECOGER', 'DOMICILIO'])).toBe("('RECOGER', 'DOMICILIO')");
  });

  it('escapa las comillas simples para no romper el SQL', () => {
    expect(aTexto(["D'ONOFRIO"])).toBe("('D''ONOFRIO')");
  });
});
