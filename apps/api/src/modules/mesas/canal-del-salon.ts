/**
 * CANAL DEL SALÓN (ADR-24): el "altavoz" que avisa "el salón cambió".
 *
 * Como el timbre de la cocina: no dice QUÉ plato salió, solo que hay algo
 * nuevo; quien lo oye va a mirar. Aquí, quien oye el aviso vuelve a pedir la
 * foto completa del salón (GET /admin/salon). Así nunca se aplica un cambio
 * en desorden ni se pierde uno durante una reconexión.
 *
 * La VERSIÓN sube con cada aviso. Sirve para que el dispositivo ignore un
 * aviso repetido, pero no es un dato para guardar: vive en la memoria del
 * proceso y vuelve a 0 si el servidor se reinicia. Por eso, al (re)conectar,
 * el dispositivo SIEMPRE vuelve a pedir la foto.
 *
 * Vive en memoria: con UN servidor funciona; con varios, cada uno avisaría
 * solo a sus conectados y habría que usar LISTEN/NOTIFY de PostgreSQL.
 */
import { EventEmitter } from 'node:events';

export interface CanalDelSalon {
  /** Versión actual del salón (sube con cada cambio). */
  version(): number;
  /** "El salón cambió": sube la versión y avisa a todos los que escuchan. */
  avisar(): void;
  /** Escucha los avisos. Devuelve la función para dejar de escuchar. */
  escuchar(alCambiar: (version: number) => void): () => void;
  /** Cuántos dispositivos escuchan ahora mismo. */
  oyentes(): number;
}

export function crearCanalDelSalon(): CanalDelSalon {
  const emisor = new EventEmitter();
  // Cada dispositivo conectado es un oyente: sin este ajuste, Node advierte
  // con más de 10 (pensando que es una fuga de memoria)
  emisor.setMaxListeners(0);
  let version = 0;

  return {
    version: () => version,
    avisar() {
      version += 1;
      emisor.emit('cambio', version);
    },
    escuchar(alCambiar) {
      emisor.on('cambio', alCambiar);
      return () => emisor.off('cambio', alCambiar);
    },
    oyentes: () => emisor.listenerCount('cambio'),
  };
}
