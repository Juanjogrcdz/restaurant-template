// Pantalla PROVISIONAL de la parte 4a: comprueba el tema, el esqueleto y los
// errores. En la parte 4b se reemplaza por la tienda (features/storefront y menu).
import { useQuery } from '@tanstack/react-query';
import { consultaPerfilRestaurante } from './shared/api/consultas';
import { AvisoDeEspera } from './shared/ui/AvisoDeEspera';
import { Esqueleto } from './shared/ui/Esqueleto';
import { MensajeDeError } from './shared/ui/MensajeDeError';

export function App() {
  const perfil = useQuery(consultaPerfilRestaurante);

  return (
    <div className="min-h-screen">
      <header className="bg-acento px-4 py-6 text-sobre-acento">
        {perfil.data ? (
          <h1 className="text-2xl font-bold">{perfil.data.nombreComercial}</h1>
        ) : (
          <Esqueleto className="h-8 w-48 bg-white/20" />
        )}
      </header>

      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <AvisoDeEspera cargando={perfil.isPending} />
        {perfil.isError && (
          <MensajeDeError error={perfil.error} alReintentar={() => void perfil.refetch()} />
        )}
        {perfil.data && (
          <button
            type="button"
            className="rounded-md bg-primario px-4 py-2 font-medium text-sobre-primario"
          >
            Botón con el color primario
          </button>
        )}
      </main>
    </div>
  );
}
