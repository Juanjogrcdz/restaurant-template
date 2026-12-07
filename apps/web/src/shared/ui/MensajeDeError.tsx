import { mensajeAmigable } from './mensaje-de-error';

export function MensajeDeError({
  error,
  alReintentar,
}: {
  error: unknown;
  alReintentar?: () => void;
}) {
  return (
    <div role="alert" className="rounded-lg border border-stone-200 bg-white p-6 text-center">
      <p className="text-stone-700">{mensajeAmigable(error)}</p>
      {alReintentar && (
        <button
          type="button"
          onClick={alReintentar}
          className="mt-4 rounded-md bg-primario px-4 py-2 font-medium text-sobre-primario hover:opacity-90"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
