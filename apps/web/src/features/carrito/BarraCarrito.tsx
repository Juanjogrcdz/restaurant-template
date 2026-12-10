/**
 * Barra fija abajo con el resumen del pedido ("Ver mi pedido · 3 · $ 24.000").
 * Solo aparece cuando hay algo en el carrito. Al tocarla, abre el panel.
 */
import { formatearPrecio, type PerfilRestaurante } from '@restaurante/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { consultaMenu } from '../menu/consulta-menu';
import { resumirCarrito } from './carrito';
import { PanelCarrito } from './PanelCarrito';
import { useCarrito } from './ProveedorDeCarrito';

export function BarraCarrito({ perfil }: { perfil: PerfilRestaurante | undefined }) {
  const { lineas } = useCarrito();
  // El menú COMPLETO (sin filtro): de ahí salen los precios vigentes. Es la
  // misma entrada de caché que ya cargó la página, así que no hay otra petición.
  const menu = useQuery(consultaMenu(null));
  const [abierto, setAbierto] = useState(false);
  const botonBarra = useRef<HTMLButtonElement>(null);

  const cerrar = useCallback(() => {
    setAbierto(false);
    botonBarra.current?.focus(); // el foco vuelve a donde estaba
  }, []);

  if (!perfil || !menu.data) return null;
  // Con el panel abierto se sigue mostrando aunque se quite el último plato
  // (verá "Tu pedido está vacío" en lugar de desaparecer de golpe)
  if (lineas.length === 0 && !abierto) return null;

  const resumen = resumirCarrito(lineas, menu.data);
  const total = formatearPrecio(resumen.total, perfil.monedaCodigo, perfil.formatoRegional);

  return (
    <>
      {lineas.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 p-3 sm:p-4">
          <button
            ref={botonBarra}
            type="button"
            onClick={() => setAbierto(true)}
            className="mx-auto flex w-full max-w-md items-center justify-between rounded-full bg-primario px-5 py-3 font-semibold text-sobre-primario shadow-lg hover:opacity-95"
          >
            <span>
              Ver mi pedido{' '}
              <span className="ml-1 rounded-full bg-black/15 px-2 py-0.5 text-sm">
                {resumen.unidades}
              </span>
            </span>
            <span>{total}</span>
          </button>
        </div>
      )}

      {abierto && (
        <PanelCarrito
          resumen={resumen}
          moneda={perfil}
          abiertoAhora={perfil.abiertoAhora}
          alCerrar={cerrar}
        />
      )}
    </>
  );
}
