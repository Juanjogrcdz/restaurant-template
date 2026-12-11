/**
 * Paso 2 del panel: datos de quien pide y envío del pedido.
 *
 * Se valida con el MISMO esquema que usa la API (crearPedidoSchema, de shared):
 * los errores comunes se ven al instante, sin viajar al servidor. Pero el
 * servidor vuelve a validar todo: la validación del navegador es comodidad,
 * no seguridad (cualquiera puede saltársela).
 */
import { type CrearPedidoEntrada, crearPedidoSchema, type TipoEntrega } from '@restaurante/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { ErrorDeApi } from '../../shared/api/cliente';
import type { Carrito } from '../carrito/carrito';
import { useCarrito } from '../carrito/ProveedorDeCarrito';
import { enviarPedido } from './api-pedidos';
import { esPorPlatosNoDisponibles, mensajeErrorPedido } from './mensaje-error-pedido';
import type { EstadoNavegacionPedido } from './PaginaPedido';

export interface DatosCliente {
  nombreCliente: string;
  telefonoContacto: string;
  tipoEntrega: TipoEntrega;
  direccionEntrega: string;
  notasGenerales: string;
}

export const DATOS_CLIENTE_VACIOS: DatosCliente = {
  nombreCliente: '',
  telefonoContacto: '',
  tipoEntrega: 'DOMICILIO',
  direccionEntrega: '',
  notasGenerales: '',
};

/** Orden de los campos en pantalla: el foco va al PRIMERO que tenga error. */
const CAMPOS = ['nombreCliente', 'telefonoContacto', 'direccionEntrega', 'notasGenerales'] as const;
type Campo = (typeof CAMPOS)[number];
type Errores = Partial<Record<Campo | 'items', string>>;

const idDe = (campo: Campo) => `campo-${campo}`;

export function FormularioPedido({
  datos,
  alCambiar,
  lineas,
  total,
  alVolver,
  alPlatosNoDisponibles,
}: {
  datos: DatosCliente;
  alCambiar: (datos: DatosCliente) => void;
  lineas: Carrito;
  /** Total ya formateado ("$ 16.000"). */
  total: string;
  alVolver: () => void;
  /** Algún plato se agotó mientras llenaba el formulario: hay que volver al carrito. */
  alPlatosNoDisponibles: (mensaje: string) => void;
}) {
  const consultas = useQueryClient();
  const navegar = useNavigate();
  const { vaciar } = useCarrito();
  const [errores, setErrores] = useState<Errores>({});

  // Un POST NUNCA se reintenta solo (las mutaciones no reintentan por defecto):
  // si la respuesta se perdiera, reintentar podría crear el pedido dos veces.
  const envio = useMutation({
    mutationFn: enviarPedido,
    onSuccess: (creado) => {
      const estado: EstadoNavegacionPedido = { whatsappUrl: creado.whatsappUrl };
      void navegar(`/pedido/${creado.codigoCorto}`, { state: estado });
      vaciar();
    },
    onError: (error) => {
      if (esPorPlatosNoDisponibles(error)) {
        // Recarga el menú: los platos rechazados aparecerán como "No disponible"
        void consultas.invalidateQueries({ queryKey: ['catalogo'] });
        alPlatosNoDisponibles(mensajeErrorPedido(error));
      } else if (error instanceof ErrorDeApi && error.codigo === 'RESTAURANTE_CERRADO') {
        void consultas.invalidateQueries({ queryKey: ['restaurante'] });
      }
    },
  });

  // Al llegar a este paso, el foco va al primer campo
  useEffect(() => {
    document.getElementById(idDe('nombreCliente'))?.focus();
  }, []);

  const cambiar = (campo: keyof DatosCliente, valor: string) => {
    alCambiar({ ...datos, [campo]: valor });
    if (campo in errores) setErrores({ ...errores, [campo]: undefined });
  };

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (envio.isPending) return; // doble toque: un solo pedido

    const entrada: CrearPedidoEntrada = {
      ...datos,
      direccionEntrega: datos.tipoEntrega === 'DOMICILIO' ? datos.direccionEntrega : undefined,
      // Solo "qué y cuánto": el precio lo pone el servidor
      items: lineas.map(({ platoId, cantidad, notas }) => ({ platoId, cantidad, notas })),
    };
    const validacion = crearPedidoSchema.safeParse(entrada);
    if (!validacion.success) {
      const porCampo = z.flattenError(validacion.error).fieldErrors;
      const nuevos: Errores = {};
      for (const [campo, mensajes] of Object.entries(porCampo)) {
        nuevos[campo as keyof Errores] = mensajes?.[0];
      }
      setErrores(nuevos);
      const primero = CAMPOS.find((campo) => nuevos[campo]);
      if (primero) document.getElementById(idDe(primero))?.focus();
      return;
    }

    setErrores({});
    // Se envía lo VALIDADO, no lo escrito: viene normalizado (sin espacios de
    // sobra) y sin claves extra (Zod descarta lo que no está en el esquema)
    envio.mutate(validacion.data);
  };

  const claseCampo = (campo: Campo) =>
    `w-full rounded-lg border px-3 py-2 ${errores[campo] ? 'border-rose-500' : 'border-stone-300'}`;

  return (
    <form onSubmit={alEnviar} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <button
          type="button"
          onClick={alVolver}
          className="text-sm text-stone-600 underline hover:text-stone-900"
        >
          ← Volver al pedido
        </button>

        <CampoTexto etiqueta="Tu nombre" campo="nombreCliente" error={errores.nombreCliente}>
          <input
            id={idDe('nombreCliente')}
            value={datos.nombreCliente}
            onChange={(evento) => cambiar('nombreCliente', evento.target.value)}
            autoComplete="name"
            maxLength={100}
            {...atributosDeError('nombreCliente', errores)}
            className={claseCampo('nombreCliente')}
          />
        </CampoTexto>

        <CampoTexto
          etiqueta="Teléfono de contacto"
          campo="telefonoContacto"
          error={errores.telefonoContacto}
        >
          <input
            id={idDe('telefonoContacto')}
            type="tel"
            inputMode="tel"
            value={datos.telefonoContacto}
            onChange={(evento) => cambiar('telefonoContacto', evento.target.value)}
            autoComplete="tel"
            maxLength={25}
            {...atributosDeError('telefonoContacto', errores)}
            className={claseCampo('telefonoContacto')}
          />
        </CampoTexto>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">¿Cómo lo recibes?</legend>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['DOMICILIO', 'A domicilio'],
                ['RECOGER', 'Recoger en el local'],
              ] as const
            ).map(([valor, texto]) => (
              <label
                key={valor}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                  datos.tipoEntrega === valor ? 'border-primario font-semibold' : 'border-stone-300'
                }`}
              >
                <input
                  type="radio"
                  name="tipoEntrega"
                  value={valor}
                  checked={datos.tipoEntrega === valor}
                  onChange={() => cambiar('tipoEntrega', valor)}
                  className="accent-primario"
                />
                {texto}
              </label>
            ))}
          </div>
        </fieldset>

        {datos.tipoEntrega === 'DOMICILIO' && (
          <CampoTexto
            etiqueta="Dirección de entrega"
            campo="direccionEntrega"
            error={errores.direccionEntrega}
          >
            <input
              id={idDe('direccionEntrega')}
              value={datos.direccionEntrega}
              onChange={(evento) => cambiar('direccionEntrega', evento.target.value)}
              autoComplete="street-address"
              maxLength={300}
              placeholder="Calle, número, barrio, apartamento…"
              {...atributosDeError('direccionEntrega', errores)}
              className={claseCampo('direccionEntrega')}
            />
          </CampoTexto>
        )}

        <CampoTexto
          etiqueta="Notas para el restaurante (opcional)"
          campo="notasGenerales"
          error={errores.notasGenerales}
        >
          <textarea
            id={idDe('notasGenerales')}
            value={datos.notasGenerales}
            onChange={(evento) => cambiar('notasGenerales', evento.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Ej.: pago en efectivo con billete de $50.000"
            {...atributosDeError('notasGenerales', errores)}
            className={claseCampo('notasGenerales')}
          />
        </CampoTexto>
      </div>

      <footer className="space-y-3 border-t border-stone-200 px-5 py-4">
        {(envio.isError || errores.items) && (
          <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
            {errores.items ?? mensajeErrorPedido(envio.error)}
          </p>
        )}
        <div className="flex items-center justify-between text-lg font-bold">
          <span>Total</span>
          <span>{total}</span>
        </div>
        <button
          type="submit"
          disabled={envio.isPending}
          className="w-full rounded-full bg-primario px-5 py-3 font-semibold text-sobre-primario shadow hover:opacity-95 disabled:opacity-60"
        >
          {envio.isPending ? 'Enviando…' : 'Confirmar pedido'}
        </button>
      </footer>
    </form>
  );
}

function atributosDeError(campo: Campo, errores: Errores) {
  return errores[campo]
    ? { 'aria-invalid': true as const, 'aria-describedby': `error-${campo}` }
    : {};
}

function CampoTexto({
  etiqueta,
  campo,
  error,
  children,
}: {
  etiqueta: string;
  campo: Campo;
  error: string | undefined;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={idDe(campo)} className="mb-1 block text-sm font-medium">
        {etiqueta}
      </label>
      {children}
      {error && (
        <p id={`error-${campo}`} className="mt-1 text-sm text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
