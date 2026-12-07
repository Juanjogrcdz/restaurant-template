import type { PerfilRestaurante } from '@restaurante/shared';
import { Esqueleto } from '../../shared/ui/Esqueleto';

export function EncabezadoTienda({ perfil }: { perfil: PerfilRestaurante | undefined }) {
  return (
    <header className="bg-acento text-sobre-acento">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        {perfil ? (
          <>
            <EstadoApertura abierto={perfil.abiertoAhora} />
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              {perfil.nombreComercial}
            </h1>
            {perfil.eslogan && <p className="mt-2 text-lg opacity-80">{perfil.eslogan}</p>}
          </>
        ) : (
          <div className="space-y-3">
            <Esqueleto className="h-6 w-24 rounded-full bg-white/20" />
            <Esqueleto className="h-9 w-64 bg-white/20" />
            <Esqueleto className="h-5 w-48 bg-white/20" />
          </div>
        )}
      </div>
    </header>
  );
}

/** Verde y rojo son colores de SIGNIFICADO (no de marca): no cambian con el tema. */
function EstadoApertura({ abierto }: { abierto: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
        abierto ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
      }`}
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${abierto ? 'bg-emerald-500' : 'bg-rose-500'}`}
      />
      {abierto ? 'Abierto ahora' : 'Cerrado ahora'}
    </span>
  );
}
