/**
 * Lecturas INTERNAS del módulo restaurante, compartidas por sus slices y su
 * contrato. Son privadas del módulo: ESLint impide que otro módulo las importe.
 */
import { asc, eq } from 'drizzle-orm';
import { configuracionRestaurante, horarios } from '../../db/schema/restaurante';
import type { BaseDeDatos } from '../../shared/db/cliente';
import { ErrorDeAplicacion } from '../../shared/http/errores';

export async function leerConfiguracion(db: BaseDeDatos) {
  const [configuracion] = await db
    .select()
    .from(configuracionRestaurante)
    .where(eq(configuracionRestaurante.id, 1));

  if (!configuracion) {
    // Error de instalación, no del cliente: falta ejecutar el seed o la configuración inicial
    throw new ErrorDeAplicacion(
      503,
      'RESTAURANTE_NO_CONFIGURADO',
      'El restaurante aún no ha sido configurado',
    );
  }

  return configuracion;
}

export function leerHorarios(db: BaseDeDatos) {
  return db
    .select({
      diaSemana: horarios.diaSemana,
      horaApertura: horarios.horaApertura,
      horaCierre: horarios.horaCierre,
      cerrado: horarios.cerrado,
    })
    .from(horarios)
    .orderBy(asc(horarios.diaSemana));
}
