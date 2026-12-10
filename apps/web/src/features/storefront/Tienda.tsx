import { useQuery } from '@tanstack/react-query';
import { consultaPerfilRestaurante } from '../../shared/api/consultas';
import { AvisoDeEspera } from '../../shared/ui/AvisoDeEspera';
import { MensajeDeError } from '../../shared/ui/MensajeDeError';
import { BarraCarrito } from '../carrito/BarraCarrito';
import { SeccionMenu } from '../menu/SeccionMenu';
import { BuscarPedido } from '../pedido/BuscarPedido';
import { EncabezadoTienda } from './EncabezadoTienda';
import { SeccionHorarios } from './SeccionHorarios';
import { SeccionUbicacion } from './SeccionUbicacion';

/**
 * Página pública. El perfil y el menú se piden EN PARALELO (cada sección
 * dispara su consulta al montarse), y cada una muestra su propio esqueleto:
 * lo que llega primero se ve primero.
 */
export function Tienda() {
  const perfil = useQuery(consultaPerfilRestaurante);

  return (
    <div className="min-h-screen">
      <EncabezadoTienda perfil={perfil.data} />

      {/* pb-28: espacio para que la barra del pedido no tape el último plato */}
      <main className="mx-auto max-w-5xl space-y-10 px-4 pt-8 pb-28">
        {/* Arriba, no junto al menú: en un celular el menú queda fuera de la
            pantalla y el visitante nunca vería el aviso. Va ligado al perfil,
            la primera petición que "despierta" al servidor gratuito. */}
        <AvisoDeEspera cargando={perfil.isPending} />

        {perfil.isError && !perfil.data ? (
          <MensajeDeError error={perfil.error} alReintentar={() => void perfil.refetch()} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <SeccionHorarios perfil={perfil.data} />
            <SeccionUbicacion perfil={perfil.data} />
          </div>
        )}

        <section aria-labelledby="titulo-menu">
          <h2 id="titulo-menu" className="mb-4 text-2xl font-bold">
            Nuestro menú
          </h2>
          <SeccionMenu moneda={perfil.data} />
        </section>

        <BuscarPedido />
      </main>

      <BarraCarrito perfil={perfil.data} />
    </div>
  );
}
