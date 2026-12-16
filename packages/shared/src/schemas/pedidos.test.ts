import { describe, expect, it } from 'vitest';
import {
  codigoCortoSchema,
  crearPedidoSchema,
  type CrearPedidoEntrada,
  filtrosPedidosOperacionSchema,
} from './pedidos';

const PLATO = '0b6f1c2e-7a1d-4c55-9a3e-2f1d8e9c4b10';

const pedidoValido: CrearPedidoEntrada = {
  nombreCliente: 'Ana Pérez',
  telefonoContacto: '+57 300 123 4567',
  tipoEntrega: 'RECOGER',
  items: [{ platoId: PLATO, cantidad: 2 }],
};

/** Mensajes de error de un intento de validación, por campo. */
function erroresDe(entrada: unknown): Record<string, string[] | undefined> {
  const resultado = crearPedidoSchema.safeParse(entrada);
  if (resultado.success) return {};
  const errores: Record<string, string[]> = {};
  for (const problema of resultado.error.issues) {
    const campo = problema.path.join('.');
    (errores[campo] ??= []).push(problema.message);
  }
  return errores;
}

describe('codigoCortoSchema', () => {
  it('normaliza lo que la persona escribe a mano', () => {
    expect(codigoCortoSchema.parse('  ped-7k3qx ')).toBe('PED-7K3QX');
  });

  it.each([
    ['letra ambigua O', 'PED-7K3QO'],
    ['número ambiguo 1', 'PED-1K3QX'],
    ['letra ambigua I', 'PED-IK3QX'],
    ['letra ambigua L', 'PED-LK3QX'],
    ['muy corto', 'PED-7K3Q'],
    ['sin prefijo', '7K3QX'],
    ['inyección', "PED-7K3QX' OR 1=1"],
  ])('rechaza: %s', (_caso, codigo) => {
    expect(codigoCortoSchema.safeParse(codigo).success).toBe(false);
  });
});

describe('crearPedidoSchema', () => {
  it('acepta un pedido válido para recoger', () => {
    expect(crearPedidoSchema.safeParse(pedidoValido).success).toBe(true);
  });

  it('NO tiene campo de precio: un precio enviado por el navegador se descarta', () => {
    const conPrecioFalso = {
      ...pedidoValido,
      total: '1.00',
      items: [{ platoId: PLATO, cantidad: 2, precio: '1.00' }],
    };

    const pedido = crearPedidoSchema.parse(conPrecioFalso);

    expect(pedido).not.toHaveProperty('total');
    expect(pedido.items[0]).not.toHaveProperty('precio');
  });

  it('exige dirección para domicilio', () => {
    const errores = erroresDe({
      ...pedidoValido,
      tipoEntrega: 'DOMICILIO',
      direccionEntrega: '  ',
    });

    expect(errores['direccionEntrega']).toEqual(['La dirección es obligatoria para domicilios']);
  });

  it('acepta domicilio con dirección', () => {
    const resultado = crearPedidoSchema.safeParse({
      ...pedidoValido,
      tipoEntrega: 'DOMICILIO',
      direccionEntrega: 'Calle 1 # 2-3',
    });

    expect(resultado.success).toBe(true);
  });

  it('convierte notas vacías en "sin notas"', () => {
    const pedido = crearPedidoSchema.parse({
      ...pedidoValido,
      notasGenerales: '   ',
      items: [{ platoId: PLATO, cantidad: 1, notas: '' }],
    });

    expect(pedido.notasGenerales).toBeUndefined();
    expect(pedido.items[0]?.notas).toBeUndefined();
  });

  it.each([
    ['carrito vacío', { items: [] }, 'items'],
    ['cantidad 0', { items: [{ platoId: PLATO, cantidad: 0 }] }, 'items.0.cantidad'],
    ['cantidad decimal', { items: [{ platoId: PLATO, cantidad: 1.5 }] }, 'items.0.cantidad'],
    ['cantidad absurda', { items: [{ platoId: PLATO, cantidad: 51 }] }, 'items.0.cantidad'],
    ['plato con id inválido', { items: [{ platoId: '123', cantidad: 1 }] }, 'items.0.platoId'],
    ['nombre de una letra', { nombreCliente: 'A' }, 'nombreCliente'],
    ['teléfono con letras', { telefonoContacto: '300-ABC-4567' }, 'telefonoContacto'],
    ['teléfono muy corto', { telefonoContacto: '12345' }, 'telefonoContacto'],
    ['tipo de entrega inventado', { tipoEntrega: 'DRON' }, 'tipoEntrega'],
  ])('rechaza: %s', (_caso, cambio, campo) => {
    expect(erroresDe({ ...pedidoValido, ...cambio })).toHaveProperty([campo]);
  });

  it('teléfono vacío: el PRIMER mensaje pide escribirlo (no habla de formato)', () => {
    expect(erroresDe({ ...pedidoValido, telefonoContacto: '   ' }).telefonoContacto?.[0]).toBe(
      'Escribe tu teléfono',
    );
  });

  it('rechaza más de 30 líneas', () => {
    const items = Array.from({ length: 31 }, () => ({ platoId: PLATO, cantidad: 1 }));

    expect(erroresDe({ ...pedidoValido, items })).toHaveProperty(['items']);
  });
});

describe('filtrosPedidosOperacionSchema (GET /admin/pedidos)', () => {
  it('sin parámetros: todos los estados, 30 por página', () => {
    expect(filtrosPedidosOperacionSchema.parse({})).toEqual({ estado: [], limite: 30 });
  });

  it('estados separados por coma o repetidos, sin duplicados ni espacios', () => {
    expect(
      filtrosPedidosOperacionSchema.parse({ estado: ['EN_PROCESO, PAGADO', 'EN_PROCESO'] }).estado,
    ).toEqual(['EN_PROCESO', 'PAGADO']);
  });

  it('una búsqueda vacía o de espacios es "sin búsqueda"', () => {
    expect(filtrosPedidosOperacionSchema.parse({ q: '   ' }).q).toBeUndefined();
  });

  it('el límite llega como texto en la URL y se convierte a número', () => {
    expect(filtrosPedidosOperacionSchema.parse({ limite: '5' }).limite).toBe(5);
  });

  it.each([
    ['estado inventado', { estado: 'REGALADO' }],
    ['límite 0', { limite: '0' }],
    ['límite 101', { limite: '101' }],
    ['búsqueda de 101 caracteres', { q: 'x'.repeat(101) }],
    ['parámetro desconocido', { orden: 'asc' }],
  ])('rechaza: %s', (_caso, entrada) => {
    expect(filtrosPedidosOperacionSchema.safeParse(entrada).success).toBe(false);
  });
});
