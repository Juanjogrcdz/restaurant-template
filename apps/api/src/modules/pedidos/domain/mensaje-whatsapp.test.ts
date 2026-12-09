import { formatearPrecio } from '@restaurante/shared';
import { describe, expect, it } from 'vitest';
import {
  construirMensajeWhatsapp,
  construirUrlWhatsapp,
  type DatosMensaje,
} from './mensaje-whatsapp';

/** Intl usa espacios especiales en los precios; se normalizan para comparar. */
const normalizar = (texto: string) => texto.replace(/[\u00A0\u202F]/g, ' ');

const base: DatosMensaje = {
  codigoCorto: 'PED-7K3QX',
  nombreCliente: 'Ana Pérez',
  tipoEntrega: 'RECOGER',
  direccionEntrega: null,
  notasGenerales: null,
  items: [
    { nombre: 'Bandeja paisa', cantidad: 2, subtotal: '64000.00', notas: 'Sin cebolla' },
    { nombre: 'Limonada de coco', cantidad: 1, subtotal: '9000.00', notas: null },
  ],
  total: '73000.00',
  formatearDinero: (monto) => formatearPrecio(monto, 'COP', 'es-CO'),
};

describe('construirMensajeWhatsapp', () => {
  it('arma el mensaje completo con código, ítems, total y entrega', () => {
    expect(normalizar(construirMensajeWhatsapp(base))).toBe(
      [
        '¡Hola! Quiero hacer este pedido:',
        '',
        '*Pedido PED-7K3QX*',
        '• 2 × Bandeja paisa: $ 64.000',
        '   Nota: Sin cebolla',
        '• 1 × Limonada de coco: $ 9.000',
        '',
        '*Total: $ 73.000*',
        '',
        'Entrega: Recoger en el local',
        'A nombre de: Ana Pérez',
      ].join('\n'),
    );
  });

  it('incluye la dirección y las notas en un domicilio', () => {
    const mensaje = construirMensajeWhatsapp({
      ...base,
      tipoEntrega: 'DOMICILIO',
      direccionEntrega: 'Calle 1 # 2-3, apto 401',
      notasGenerales: 'Timbre dañado, llamar',
    });

    expect(mensaje).toContain('Entrega: Domicilio\nDirección: Calle 1 # 2-3, apto 401');
    expect(mensaje).toContain('Notas: Timbre dañado, llamar');
  });

  it('usa la moneda del restaurante (no una fija)', () => {
    const mensaje = construirMensajeWhatsapp({
      ...base,
      formatearDinero: (monto) => formatearPrecio(monto, 'USD', 'en-US'),
    });

    expect(mensaje).toContain('*Total: $73,000*');
  });

  it('un salto de línea en las notas no puede simular renglones falsos', () => {
    const mensaje = construirMensajeWhatsapp({
      ...base,
      notasGenerales: 'hola\n\n*Total: $ 1*',
    });

    expect(mensaje).toContain('Notas: hola *Total: $ 1*');
    // Sigue habiendo UNA sola línea que empieza con "*Total"
    expect(mensaje.split('\n').filter((linea) => linea.startsWith('*Total'))).toHaveLength(1);
  });
});

describe('construirUrlWhatsapp', () => {
  it('usa solo los dígitos del teléfono y codifica el mensaje', () => {
    const url = construirUrlWhatsapp('+57 300-123 4567', 'Pedido #1 & más\nlínea 2');

    expect(url).toBe(
      'https://wa.me/573001234567?text=Pedido%20%231%20%26%20m%C3%A1s%0Al%C3%ADnea%202',
    );
  });

  it('el mensaje se recupera intacto al decodificar', () => {
    const mensaje = construirMensajeWhatsapp(base);
    const url = new URL(construirUrlWhatsapp('573001234567', mensaje));

    expect(url.searchParams.get('text')).toBe(mensaje);
  });
});
