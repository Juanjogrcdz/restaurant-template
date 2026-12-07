/**
 * CONTRATO PÚBLICO del módulo restaurante: la "ventanilla" por la que otros
 * módulos le hacen preguntas. Es lo ÚNICO del módulo que otros pueden importar
 * (lo verifica ESLint).
 *
 * Reglas: pocas preguntas, respuestas con datos simples (nunca filas de la
 * base de datos) y solo lectura.
 */
import type { Dependencias } from '../../../shared/dependencias';
import { leerConfiguracion, leerHorarios } from '../consultas';
import { estaAbierto } from '../domain/horario';

export interface RestauranteContract {
  /** ¿El restaurante acepta pedidos en este instante? (lo usará crear-pedido) */
  estaAbiertoAhora(): Promise<boolean>;
}

export function crearRestauranteContract({ db, reloj }: Dependencias): RestauranteContract {
  return {
    async estaAbiertoAhora() {
      const [configuracion, turnos] = await Promise.all([leerConfiguracion(db), leerHorarios(db)]);
      return estaAbierto(turnos, reloj(), configuracion.zonaHoraria);
    },
  };
}
