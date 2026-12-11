/**
 * MENSAJE DE WHATSAPP del pedido.
 *
 * Flujo: el pedido se guarda en la base de datos y la API devuelve un enlace
 * wa.me con este mensaje ya escrito. El cliente solo toca "Enviar" en SU
 * WhatsApp, y el restaurante lo recibe en el suyo.
 *
 * IMPORTANTE: el mensaje es una COMODIDAD, no la fuente de verdad. El cliente
 * podría editarlo antes de enviarlo (cambiar el total, por ejemplo). Lo que
 * vale es el pedido guardado: el restaurante lo verifica con el código.
 */
import type { TipoEntrega } from '@restaurante/shared';

export interface DatosMensaje {
  codigoCorto: string;
  nombreCliente: string;
  tipoEntrega: TipoEntrega;
  direccionEntrega: string | null;
  notasGenerales: string | null;
  items: { nombre: string; cantidad: number; subtotal: string; notas: string | null }[];
  total: string;
  /** Formatea dinero con la moneda y el formato regional del restaurante. */
  formatearDinero: (monto: string) => string;
}

const NOMBRE_ENTREGA: Record<TipoEntrega, string> = {
  RECOGER: 'Recoger en el local',
  DOMICILIO: 'Domicilio',
};

/**
 * Los textos que escribe el cliente se "desactivan" antes de entrar al mensaje:
 *   - Van en UNA sola línea: un salto de línea podría simular renglones del
 *     pedido ("*Total: $ 1*").
 *   - Sin los símbolos de formato de WhatsApp (* _ ~ `): nadie puede poner
 *     un total falso en negrita que parezca el verdadero.
 *   - Sin caracteres invisibles de formato Unicode (p. ej. U+202E, que voltea
 *     el texto a la derecha): lo que se lee es lo que se escribió.
 * Es como pasar un documento por la fotocopiadora: el contenido llega, los
 * trucos de formato no.
 */
function textoDelCliente(texto: string): string {
  return texto
    .replace(/\p{Cf}/gu, '')
    .replace(/[*_~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function construirMensajeWhatsapp(datos: DatosMensaje): string {
  const { formatearDinero: dinero } = datos;
  const lineas: string[] = [
    '¡Hola! Quiero hacer este pedido:',
    '',
    `*Pedido ${datos.codigoCorto}*`,
  ];

  for (const item of datos.items) {
    lineas.push(`• ${item.cantidad} × ${item.nombre}: ${dinero(item.subtotal)}`);
    if (item.notas) lineas.push(`   Nota: ${textoDelCliente(item.notas)}`);
  }

  lineas.push('', `*Total: ${dinero(datos.total)}*`, '');
  lineas.push(`Entrega: ${NOMBRE_ENTREGA[datos.tipoEntrega]}`);
  if (datos.tipoEntrega === 'DOMICILIO' && datos.direccionEntrega) {
    lineas.push(`Dirección: ${textoDelCliente(datos.direccionEntrega)}`);
  }
  lineas.push(`A nombre de: ${textoDelCliente(datos.nombreCliente)}`);
  if (datos.notasGenerales) lineas.push(`Notas: ${textoDelCliente(datos.notasGenerales)}`);

  return lineas.join('\n');
}

/**
 * Enlace oficial de WhatsApp para abrir un chat con el mensaje escrito.
 * wa.me exige el número en formato internacional SOLO con dígitos (57300...).
 * encodeURIComponent protege los caracteres especiales (#, &, ?, saltos de línea).
 */
export function construirUrlWhatsapp(telefono: string, mensaje: string): string {
  const soloDigitos = telefono.replace(/\D/g, '');
  return `https://wa.me/${soloDigitos}?text=${encodeURIComponent(mensaje)}`;
}
