import type { BaseDeDatos } from './db/cliente';

/**
 * Lo que la aplicación necesita del "mundo exterior". Se construye una vez en
 * server.ts y se pasa hacia abajo (inyección de dependencias). Las pruebas
 * pasan sus propias versiones: una base de datos dentro de una transacción,
 * un reloj detenido en "sábado 01:59", etc.
 */
export interface Dependencias {
  db: BaseDeDatos;
  /** Devuelve el instante actual. En producción: () => new Date(). */
  reloj: () => Date;
}
