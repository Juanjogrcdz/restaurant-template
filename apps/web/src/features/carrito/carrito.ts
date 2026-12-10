/**
 * CARRITO: lógica pura (sin React), fácil de probar.
 *
 * El carrito guarda SOLO "qué plato y cuántos" (+ notas). NO guarda precios ni
 * nombres: esos se toman del menú actual al mostrarlo. Así, si el restaurante
 * cambia un precio o agota un plato, el carrito lo refleja al instante, y el
 * cliente nunca ve un total distinto del que después calcula el servidor.
 *
 * Se guarda en localStorage (ESPECIFICACION §7, Fase 2): si el cliente cierra
 * la pestaña y vuelve, su pedido sigue ahí.
 */
import { calcularTotales, LIMITES_PEDIDO, type MenuPublico } from '@restaurante/shared';
import { z } from 'zod';

/** La versión en la clave permite cambiar el formato sin leer datos viejos. */
export const CLAVE_CARRITO = 'restaurante.carrito.v1';

const lineaCarritoSchema = z.object({
  platoId: z.uuid(),
  cantidad: z.number().int().min(1).max(LIMITES_PEDIDO.maxCantidadPorItem),
  notas: z.string().max(255).optional(),
});

const carritoSchema = z.array(lineaCarritoSchema).max(LIMITES_PEDIDO.maxItems);

export type LineaCarrito = z.infer<typeof lineaCarritoSchema>;
export type Carrito = LineaCarrito[];

// --- Operaciones (devuelven un carrito NUEVO; nunca modifican el anterior) ----

export function agregarPlato(carrito: Carrito, platoId: string): Carrito {
  const existente = carrito.find((linea) => linea.platoId === platoId);
  if (existente) return cambiarCantidad(carrito, platoId, existente.cantidad + 1);
  if (carrito.length >= LIMITES_PEDIDO.maxItems) return carrito;
  return [...carrito, { platoId, cantidad: 1 }];
}

/** Cantidad 0 (o menos) quita la línea; nunca pasa del máximo permitido. */
export function cambiarCantidad(carrito: Carrito, platoId: string, cantidad: number): Carrito {
  if (cantidad <= 0) return quitarPlato(carrito, platoId);
  const limitada = Math.min(cantidad, LIMITES_PEDIDO.maxCantidadPorItem);
  return carrito.map((linea) =>
    linea.platoId === platoId ? { ...linea, cantidad: limitada } : linea,
  );
}

export function quitarPlato(carrito: Carrito, platoId: string): Carrito {
  return carrito.filter((linea) => linea.platoId !== platoId);
}

export function cambiarNotas(carrito: Carrito, platoId: string, notas: string): Carrito {
  return carrito.map((linea) =>
    linea.platoId === platoId ? { ...linea, notas: notas.slice(0, 255) || undefined } : linea,
  );
}

export function cantidadDe(carrito: Carrito, platoId: string): number {
  return carrito.find((linea) => linea.platoId === platoId)?.cantidad ?? 0;
}

// --- Resumen: el carrito unido al menú actual ---------------------------------

export interface LineaResumen extends LineaCarrito {
  nombre: string;
  precio: string;
  subtotal: string;
  /** false si se agotó o ya no está en el menú: no se puede pedir. */
  disponible: boolean;
}

export interface ResumenCarrito {
  lineas: LineaResumen[];
  /** Total SOLO de lo que se puede pedir. */
  total: string;
  unidades: number;
  hayNoDisponibles: boolean;
}

export function resumirCarrito(carrito: Carrito, menu: MenuPublico | undefined): ResumenCarrito {
  const platos = new Map(
    menu?.categorias.flatMap((categoria) => categoria.platos).map((plato) => [plato.id, plato]),
  );

  const lineas = carrito.map((linea) => {
    const plato = platos.get(linea.platoId);
    return {
      ...linea,
      nombre: plato?.nombre ?? 'Plato que ya no está en el menú',
      precio: plato?.precio ?? '0.00',
      disponible: plato?.disponible ?? false,
    };
  });

  const pedibles = lineas.filter((linea) => linea.disponible);
  const { total } = calcularTotales(
    pedibles.map((linea) => ({ precioUnitario: linea.precio, cantidad: linea.cantidad })),
  );

  return {
    lineas: lineas.map((linea) => ({
      ...linea,
      subtotal: calcularTotales([{ precioUnitario: linea.precio, cantidad: linea.cantidad }]).total,
    })),
    total,
    unidades: pedibles.reduce((suma, linea) => suma + linea.cantidad, 0),
    hayNoDisponibles: lineas.some((linea) => !linea.disponible),
  };
}

// --- Persistencia ---------------------------------------------------------------

/**
 * Lo guardado NO es confiable (pudo editarlo el usuario o una versión vieja de
 * la web): se valida, y si no sirve se descarta. Si el almacenamiento está
 * bloqueado (modo privado), el carrito simplemente no se recuerda.
 */
export function leerCarrito(almacen: Storage = localStorage): Carrito {
  try {
    const texto = almacen.getItem(CLAVE_CARRITO);
    if (texto === null) return [];
    const carrito = carritoSchema.safeParse(JSON.parse(texto));
    if (carrito.success) return carrito.data;
    almacen.removeItem(CLAVE_CARRITO);
  } catch {
    // JSON corrupto o almacenamiento bloqueado: carrito vacío
  }
  return [];
}

export function guardarCarrito(carrito: Carrito, almacen: Storage = localStorage): void {
  try {
    if (carrito.length === 0) almacen.removeItem(CLAVE_CARRITO);
    else almacen.setItem(CLAVE_CARRITO, JSON.stringify(carrito));
  } catch {
    // Sin persistencia: el carrito vive solo mientras la pestaña esté abierta
  }
}
