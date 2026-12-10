/**
 * /pedido/:codigo — estado de un pedido. Página PÚBLICA: la ve quien tenga el
 * código. Por eso la API solo entrega datos mínimos (nada de teléfono,
 * dirección ni nombre).
 *
 * Recién creado el pedido, llega aquí con el enlace de WhatsApp en el
 * "estado de navegación" (una nota que viaja con la URL sin aparecer en ella)
 * y muestra el botón grande para enviarlo.
 */
import {
  codigoCortoSchema,
  formatearPrecio,
  type PedidoPublico,
  type PerfilRestaurante,
} from '@restaurante/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ErrorDeApi } from '../../shared/api/cliente';
import { consultaPerfilRestaurante } from '../../shared/api/consultas';
import { AvisoDeEspera } from '../../shared/ui/AvisoDeEspera';
import { Esqueleto } from '../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../shared/ui/MensajeDeError';
import { consultaPedido, esEnlaceDeWhatsapp } from './api-pedidos';
import { PASOS_PEDIDO, TEXTOS_ESTADO } from './estado-pedido';

/** Lo que FormularioPedido deja en el estado de navegación al crear el pedido. */
export interface EstadoNavegacionPedido {
  whatsappUrl: string;
}

export function PaginaPedido() {
  const { codigo: codigoEnUrl = '' } = useParams();
  const codigo = codigoCortoSchema.safeParse(codigoEnUrl);
  const perfil = useQuery(consultaPerfilRestaurante);

  return (
    <div className="min-h-screen">
      <header className="bg-acento text-sobre-acento">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4 px-4 py-4">
          <Link to="/" className="font-medium underline-offset-4 hover:underline">
            ← Volver al menú
          </Link>
          <span className="truncate font-semibold">{perfil.data?.nombreComercial}</span>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-6 px-4 py-8">
        <h1 className="sr-only">Tu pedido</h1>
        {codigo.success ? (
          <SeguimientoPedido codigo={codigo.data} perfil={perfil.data} />
        ) : (
          <Aviso titulo="Código no válido">
            «{codigoEnUrl}» no es un código de pedido. Tiene la forma PED-XXXXX.
          </Aviso>
        )}
      </main>
    </div>
  );
}

function SeguimientoPedido({
  codigo,
  perfil,
}: {
  codigo: string;
  perfil: PerfilRestaurante | undefined;
}) {
  const pedido = useQuery(consultaPedido(codigo));
  const location = useLocation();
  const whatsappUrl = (location.state as EstadoNavegacionPedido | null)?.whatsappUrl;

  if (pedido.isError && !pedido.data) {
    if (pedido.error instanceof ErrorDeApi && pedido.error.estado === 404) {
      return (
        <Aviso titulo="No encontramos ese pedido">
          No hay ningún pedido con el código {codigo}. Revisa que esté bien escrito.
        </Aviso>
      );
    }
    return <MensajeDeError error={pedido.error} alReintentar={() => void pedido.refetch()} />;
  }

  if (!pedido.data || !perfil) {
    return (
      <div className="space-y-4" aria-busy="true">
        <AvisoDeEspera cargando />
        <Esqueleto className="h-32 w-full" />
        <Esqueleto className="h-48 w-full" />
      </div>
    );
  }

  return (
    <>
      {whatsappUrl && esEnlaceDeWhatsapp(whatsappUrl) && (
        <ConfirmacionWhatsapp codigo={pedido.data.codigoCorto} whatsappUrl={whatsappUrl} />
      )}
      <EstadoActual pedido={pedido.data} />
      <DetallePedido pedido={pedido.data} perfil={perfil} />
    </>
  );
}

function ConfirmacionWhatsapp({ codigo, whatsappUrl }: { codigo: string; whatsappUrl: string }) {
  return (
    <section
      aria-labelledby="titulo-confirmacion"
      className="rounded-xl border-2 border-primario bg-white p-5 text-center shadow-sm"
    >
      <h2 id="titulo-confirmacion" className="text-xl font-bold">
        ¡Pedido registrado!
      </h2>
      <p className="mt-2 text-stone-600">
        Último paso: envíanos el pedido por WhatsApp para confirmar el pago y la entrega.
      </p>
      {/* Un enlace que la persona TOCA (no una ventana que se abre sola): los
          navegadores bloquean las ventanas emergentes que no vienen de un toque */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 block rounded-full bg-primario px-5 py-3 text-lg font-semibold text-sobre-primario shadow hover:opacity-95"
      >
        Enviar pedido por WhatsApp
      </a>
      <p className="mt-3 text-sm text-stone-500">
        Guarda tu código <strong className="font-mono">{codigo}</strong>: con él puedes volver a
        consultar el estado en esta página.
      </p>
    </section>
  );
}

function EstadoActual({ pedido }: { pedido: PedidoPublico }) {
  const texto = TEXTOS_ESTADO[pedido.estado];
  const cancelado = pedido.estado === 'CANCELADO';
  const pasoActual = PASOS_PEDIDO.indexOf(pedido.estado);

  return (
    <section aria-labelledby="titulo-estado" className="rounded-xl bg-white p-5 shadow-sm">
      <p className="font-mono text-sm text-stone-500">{pedido.codigoCorto}</p>
      <h2 id="titulo-estado" className="mt-1 text-2xl font-bold">
        Estado: <span className={cancelado ? 'text-rose-700' : ''}>{texto.titulo}</span>
      </h2>
      {/* role="status": si el estado cambia mientras mira la página, el lector
          de pantalla lo anuncia sin que la persona tenga que buscarlo */}
      <p role="status" className="mt-1 text-stone-600">
        {texto.descripcion}
      </p>

      {!cancelado && (
        <ol className="mt-5 grid grid-cols-4 gap-2 text-center text-xs sm:text-sm">
          {PASOS_PEDIDO.map((paso, indice) => {
            const hecho = indice <= pasoActual;
            return (
              <li
                key={paso}
                aria-current={indice === pasoActual ? 'step' : undefined}
                className={hecho ? 'font-semibold text-stone-900' : 'text-stone-400'}
              >
                <span
                  aria-hidden="true"
                  className={`mb-1 block h-1.5 rounded-full ${hecho ? 'bg-primario' : 'bg-stone-200'}`}
                />
                {TEXTOS_ESTADO[paso].titulo}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function DetallePedido({ pedido, perfil }: { pedido: PedidoPublico; perfil: PerfilRestaurante }) {
  const precio = (monto: string) =>
    formatearPrecio(monto, perfil.monedaCodigo, perfil.formatoRegional);
  // La hora en la zona del RESTAURANTE (no la del navegador): es la que importa
  const fecha = new Intl.DateTimeFormat(perfil.formatoRegional, {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: perfil.zonaHoraria,
  }).format(new Date(pedido.creadoEn));

  return (
    <section aria-labelledby="titulo-detalle" className="rounded-xl bg-white p-5 shadow-sm">
      <h2 id="titulo-detalle" className="text-lg font-semibold">
        Detalle
      </h2>
      <ul className="mt-3 divide-y divide-stone-100">
        {pedido.items.map((item) => (
          <li key={item.nombre} className="flex justify-between gap-3 py-2">
            <span>
              {item.cantidad} × {item.nombre}
            </span>
            <span className="shrink-0">{precio(item.subtotal)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex justify-between border-t border-stone-200 pt-3 text-lg font-bold">
        <span>Total</span>
        <span>{precio(pedido.total)}</span>
      </p>
      <dl className="mt-4 space-y-1 text-sm text-stone-600">
        <div>
          <dt className="inline font-medium">Entrega: </dt>
          <dd className="inline">
            {pedido.tipoEntrega === 'DOMICILIO' ? 'A domicilio' : 'Recoger en el local'}
          </dd>
        </div>
        <div>
          <dt className="inline font-medium">Hecho el: </dt>
          <dd className="inline">{fecha}</dd>
        </div>
      </dl>
    </section>
  );
}

function Aviso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section role="alert" className="rounded-xl bg-white p-6 text-center shadow-sm">
      <h2 className="text-xl font-bold">{titulo}</h2>
      <p className="mt-2 text-stone-600">{children}</p>
      <Link
        to="/"
        className="mt-5 inline-block rounded-md bg-primario px-4 py-2 font-medium text-sobre-primario hover:opacity-90"
      >
        Ver el menú
      </Link>
    </section>
  );
}
