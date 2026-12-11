/** Botones − cantidad + con nombres accesibles que incluyen el plato. */
export function SelectorCantidad({
  nombre,
  cantidad,
  alCambiar,
}: {
  nombre: string;
  cantidad: number;
  alCambiar: (cantidad: number) => void;
}) {
  const boton =
    'flex size-8 items-center justify-center rounded-full border border-stone-300 bg-white text-lg font-semibold leading-none hover:bg-stone-100';
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={boton}
        aria-label={`Quitar uno de ${nombre}`}
        onClick={() => alCambiar(cantidad - 1)}
      >
        −
      </button>
      <span className="min-w-6 text-center font-semibold" aria-label={`Cantidad de ${nombre}`}>
        {cantidad}
      </span>
      <button
        type="button"
        className={boton}
        aria-label={`Agregar uno más de ${nombre}`}
        onClick={() => alCambiar(cantidad + 1)}
      >
        +
      </button>
    </div>
  );
}
