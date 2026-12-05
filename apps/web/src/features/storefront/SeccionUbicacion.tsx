import type { PerfilRestaurante } from '@restaurante/shared';
import { Esqueleto } from '../../shared/ui/Esqueleto';
import { Tarjeta } from './Tarjeta';

const claseEnlace =
  'inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition hover:opacity-90';

export function SeccionUbicacion({ perfil }: { perfil: PerfilRestaurante | undefined }) {
  return (
    <Tarjeta titulo="Ubicación y contacto">
      {perfil ? (
        <>
          <address className="not-italic text-stone-700">{perfil.direccionTexto}</address>
          <div className="mt-4 flex flex-wrap gap-2">
            {perfil.urlGoogleMaps && (
              <a
                href={perfil.urlGoogleMaps}
                target="_blank"
                rel="noopener noreferrer"
                className={`${claseEnlace} bg-primario text-sobre-primario`}
              >
                Cómo llegar
              </a>
            )}
            <a
              href={`https://wa.me/${perfil.telefonoWhatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${claseEnlace} border border-stone-300 text-stone-800`}
            >
              Escríbenos por WhatsApp
            </a>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          <Esqueleto className="h-5 w-3/4" />
          <Esqueleto className="h-9 w-40" />
        </div>
      )}
    </Tarjeta>
  );
}
