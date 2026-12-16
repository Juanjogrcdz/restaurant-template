export function BotonesFormulario({
  guardando,
  alCancelar,
}: {
  guardando: boolean;
  alCancelar: () => void;
}) {
  return (
    <div className="flex justify-end gap-2">
      <button
        type="button"
        onClick={alCancelar}
        className="rounded-md border border-stone-300 px-4 py-2 text-sm hover:bg-stone-100"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={guardando}
        className="rounded-md bg-primario px-4 py-2 text-sm font-medium text-sobre-primario hover:opacity-90 disabled:opacity-60"
      >
        {guardando ? 'Guardando…' : 'Guardar'}
      </button>
    </div>
  );
}
