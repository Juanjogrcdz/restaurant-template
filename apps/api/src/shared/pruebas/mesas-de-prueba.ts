/**
 * PREPARACIÓN DEL SALÓN para las pruebas del módulo mesas. Pensado para usarse
 * dentro de enTransaccionDesechable: borra el salón del seed y arma uno
 * conocido, y todo se deshace al terminar la prueba.
 */
import type { EstadoMesa, RolAdmin } from '@restaurante/shared';
import { eq, inArray, sql } from 'drizzle-orm';
import { mesas, reservas, uniones } from '../../db/schema/mesas';
import { type BaseDeDatos, db } from '../db/cliente';
import { comoUsuario, type Pedir } from './sesiones';
import { enTransaccionDesechable } from './transaccion-desechable';

/**
 * "Turno" del salón entre archivos de pruebas, que corren en paralelo. Un
 * cerrojo consultivo (advisory lock) de PostgreSQL: un número que se toma y se
 * suelta solo al terminar la transacción. Las pruebas del salón lo toman y así
 * corren de a una, sin frenar al resto de la suite.
 *
 * ¿Por qué? La prueba de la condición de carrera necesita conexiones REALES y
 * guarda sus mesas de verdad; sin el turno, otra prueba que cuenta "todas las
 * mesas" las vería a mitad de camino.
 */
const TURNO_DEL_SALON = 7_310_001;

export async function tomarTurnoDelSalon(tx: BaseDeDatos): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${TURNO_DEL_SALON})`);
}

export interface MesaDePrueba {
  id: number;
  apodo: string;
  capacidad: number;
}

/**
 * Deja el salón con exactamente estas mesas (por defecto M1..Mn de 4 puestos),
 * en este orden. Devuelve sus ids por apodo.
 */
export async function prepararSalon(
  tx: BaseDeDatos,
  definiciones: { apodo: string; capacidad?: number; estado?: EstadoMesa; activa?: boolean }[],
): Promise<Record<string, MesaDePrueba>> {
  await tomarTurnoDelSalon(tx);
  // Las reservas primero: reserva_mesas no deja borrar una mesa reservada
  await tx.delete(reservas);
  await tx.delete(mesas);
  await tx.delete(uniones);
  if (definiciones.length === 0) return {};
  const creadas = await tx
    .insert(mesas)
    .values(
      definiciones.map((d, posicion) => ({
        apodo: d.apodo,
        capacidad: d.capacidad ?? 4,
        estado: d.estado ?? 'LIBRE',
        activa: d.activa ?? true,
        ordenVisual: posicion,
      })),
    )
    .returning({ id: mesas.id, apodo: mesas.apodo, capacidad: mesas.capacidad });
  return Object.fromEntries(creadas.map((m) => [m.apodo, m]));
}

/** Une mesas directamente en la base de datos (sin pasar por la API). */
export async function unirEnBD(
  tx: BaseDeDatos,
  ids: number[],
  estado: EstadoMesa = 'LIBRE',
): Promise<number> {
  const [union] = await tx.insert(uniones).values({ estado }).returning({ id: uniones.id });
  await tx.update(mesas).set({ unionId: union!.id }).where(inArray(mesas.id, ids));
  return union!.id;
}

/** Estado y unión de una mesa, leídos de la base de datos. */
export async function mesaEnBD(tx: BaseDeDatos, id: number) {
  const [fila] = await tx
    .select({ estado: mesas.estado, unionId: mesas.unionId, activa: mesas.activa })
    .from(mesas)
    .where(eq(mesas.id, id));
  return fila;
}

/**
 * Corre una prueba con un salón conocido y una sesión del rol indicado, dentro
 * de una transacción desechable.
 *
 * El ORDEN importa: primero el salón y después el usuario, SIEMPRE. Los
 * archivos de pruebas corren en paralelo y prepararSalon bloquea las mesas del
 * seed. Si una prueba creara primero el usuario y otra primero el salón, cada
 * una esperaría a la otra para siempre (interbloqueo: PostgreSQL lo detectó
 * con el error 40P01). Es la misma regla que unir-mesas en producción:
 * bloquear siempre en el mismo orden.
 */
export function conSalon(
  rol: RolAdmin | null,
  definiciones: Parameters<typeof prepararSalon>[1],
  prueba: (tx: BaseDeDatos, pedir: Pedir, mesas: Record<string, MesaDePrueba>) => Promise<void>,
  reloj?: () => Date,
): Promise<void> {
  return enTransaccionDesechable(db, async (tx) => {
    const creadas = await prepararSalon(tx, definiciones);
    await comoUsuario(tx, rol, (pedir) => prueba(tx, pedir, creadas), reloj);
  });
}
