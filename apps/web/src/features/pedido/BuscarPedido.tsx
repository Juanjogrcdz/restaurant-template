/**
 * "¿Ya hiciste un pedido?": escribe el código y te lleva a su página de estado.
 * Acepta minúsculas y espacios ("ped-7k3qx "): el esquema compartido lo normaliza.
 */
import { codigoCortoSchema } from '@restaurante/shared';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';

export function BuscarPedido() {
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    const codigo = codigoCortoSchema.safeParse(texto);
    if (!codigo.success) {
      setError('Escribe el código tal como te llegó, por ejemplo PED-7K3QX.');
      return;
    }
    void navegar(`/pedido/${codigo.data}`);
  };

  return (
    <section
      aria-labelledby="titulo-buscar-pedido"
      className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
    >
      <h2 id="titulo-buscar-pedido" className="text-lg font-semibold">
        ¿Ya hiciste un pedido?
      </h2>
      <form onSubmit={alEnviar} noValidate className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="codigo-pedido" className="sr-only">
          Código del pedido
        </label>
        <input
          id="codigo-pedido"
          value={texto}
          onChange={(evento) => {
            setTexto(evento.target.value);
            setError(null);
          }}
          placeholder="PED-XXXXX"
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={20}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'error-codigo-pedido' : undefined}
          className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2 font-mono uppercase"
        />
        <button
          type="submit"
          className="rounded-lg bg-primario px-4 py-2 font-medium text-sobre-primario hover:opacity-90"
        >
          Consultar estado
        </button>
      </form>
      {error && (
        <p id="error-codigo-pedido" role="alert" className="mt-2 text-sm text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}
