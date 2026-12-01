/**
 * Hash y verificación de contraseñas con Argon2id.
 *
 * Un hash es una función de UNA SOLA VÍA: de la contraseña se obtiene el hash,
 * pero del hash no se puede recuperar la contraseña. Para iniciar sesión no se
 * "descifra" nada: se vuelve a calcular el hash de lo que escribió el usuario y
 * se compara.
 *
 * Argon2id es el algoritmo recomendado por OWASP. Es deliberadamente LENTO y
 * consume MEMORIA: para un usuario legítimo, unos milisegundos no importan,
 * pero para un atacante que intenta miles de millones de contraseñas por
 * segundo con tarjetas gráficas, el costo se vuelve prohibitivo.
 *
 * Cada hash incluye una "sal" aleatoria: dos usuarios con la misma contraseña
 * obtienen hashes distintos, lo que inutiliza las tablas precalculadas.
 */
import { hash, verify } from '@node-rs/argon2';

/**
 * Parámetros mínimos recomendados por OWASP para Argon2id. El algoritmo por
 * defecto de la librería ya es Argon2id. Los parámetros quedan guardados dentro
 * del propio hash ($argon2id$v=19$m=19456,t=2,p=1$...), así que pueden
 * endurecerse en el futuro sin invalidar los hashes existentes.
 */
const OPCIONES_ARGON2 = {
  memoryCost: 19_456, // KiB (19 MiB)
  timeCost: 2, // pasadas
  parallelism: 1, // hilos
} as const;

export function hashearContrasena(contrasenaPlana: string): Promise<string> {
  return hash(contrasenaPlana, OPCIONES_ARGON2);
}

export function verificarContrasena(
  hashGuardado: string,
  contrasenaPlana: string,
): Promise<boolean> {
  return verify(hashGuardado, contrasenaPlana);
}
