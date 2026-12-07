import type { BaseDeDatos } from '../db/cliente';

/** Error interno usado solo para forzar el rollback; nunca sale de este archivo. */
class DeshacerTransaccion extends Error {}

/**
 * Ejecuta `prueba` dentro de una transacción que SIEMPRE se deshace al final.
 *
 * Permite que una prueba modifique la base de datos (desactivar una categoría,
 * borrar la configuración...) sin afectar a las demás pruebas: como ensayar
 * con la escenografía y desmontarla al terminar, dejando el escenario intacto.
 */
export async function enTransaccionDesechable(
  baseDeDatos: BaseDeDatos,
  prueba: (tx: BaseDeDatos) => Promise<void>,
): Promise<void> {
  await baseDeDatos
    .transaction(async (tx) => {
      // Una transacción de Drizzle tiene la misma API de consultas que la base de datos
      await prueba(tx as unknown as BaseDeDatos);
      throw new DeshacerTransaccion();
    })
    .catch((error: unknown) => {
      if (!(error instanceof DeshacerTransaccion)) throw error;
    });
}
