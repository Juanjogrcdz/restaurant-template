/**
 * PREPARACIÓN DE DATOS para pruebas que necesitan tocar el catálogo desde
 * otro módulo (por ejemplo: "si sube el precio, el pedido conserva el viejo").
 *
 * Vive en shared/pruebas, no dentro de un módulo: como el seed, la preparación
 * de escenarios de prueba puede tocar cualquier tabla. El CÓDIGO de un módulo
 * sigue sin poder hacerlo (lo verifica ESLint).
 */
import { eq } from 'drizzle-orm';
import { platos } from '../../db/schema/catalogo';
import type { BaseDeDatos } from '../db/cliente';

/** Id de un plato de los datos demo, por su nombre. */
export async function idDePlato(baseDeDatos: BaseDeDatos, nombre: string): Promise<string> {
  const [plato] = await baseDeDatos
    .select({ id: platos.id })
    .from(platos)
    .where(eq(platos.nombre, nombre));
  if (!plato) throw new Error(`No existe el plato demo "${nombre}"`);
  return plato.id;
}

export async function cambiarPrecioDePlato(
  baseDeDatos: BaseDeDatos,
  platoId: string,
  precio: string,
): Promise<void> {
  await baseDeDatos.update(platos).set({ precioActual: precio }).where(eq(platos.id, platoId));
}
