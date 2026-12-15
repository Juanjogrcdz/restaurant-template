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

/** Lo que un pedido necesita saber del restaurante para armar el mensaje. */
export interface DatosDeVenta {
  /** Número de WhatsApp en formato internacional, solo dígitos (573001234567). */
  telefonoWhatsapp: string;
  /** Código ISO 4217 (COP, USD...). */
  monedaCodigo: string;
  /** Etiqueta BCP 47 (es-CO, en-US...). Ver ADR-14. */
  formatoRegional: string;
}

export interface RestauranteContract {
  /** ¿El restaurante acepta pedidos en este instante? (lo usa crear-pedido) */
  estaAbiertoAhora(): Promise<boolean>;
  /** Datos de contacto y de moneda para el mensaje de WhatsApp del pedido. */
  obtenerDatosDeVenta(): Promise<DatosDeVenta>;
  /** Zona horaria IANA del local (la usa seguridad para el vencimiento de sesiones). */
  obtenerZonaHoraria(): Promise<string>;
}

export function crearRestauranteContract({ db, reloj }: Dependencias): RestauranteContract {
  return {
    async estaAbiertoAhora() {
      const [configuracion, turnos] = await Promise.all([leerConfiguracion(db), leerHorarios(db)]);
      return estaAbierto(turnos, reloj(), configuracion.zonaHoraria);
    },

    async obtenerDatosDeVenta() {
      const { telefonoWhatsapp, monedaCodigo, formatoRegional } = await leerConfiguracion(db);
      return { telefonoWhatsapp, monedaCodigo, formatoRegional };
    },

    async obtenerZonaHoraria() {
      return (await leerConfiguracion(db)).zonaHoraria;
    },
  };
}
