/**
 * Pantalla del perfil del restaurante: /admin/perfil (solo ADMIN, slice #2).
 *
 * Al guardar, la respuesta de la API (el perfil público ya actualizado) se
 * pone directo en la caché: el tema del panel cambia de color en el acto y
 * la tienda lo verá en su próxima consulta.
 */
import {
  formatearPrecio,
  type PerfilRestaurante,
  perfilEntradaSchema,
  perfilRestauranteSchema,
  type Turno,
} from '@restaurante/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import { pedirApi } from '../../../shared/api/cliente';
import { consultaPerfilRestaurante } from '../../../shared/api/consultas';
import { colorDeTextoLegible } from '../../../shared/tema/tema';
import { Campo, atributosDeError, claseDeCampo } from '../../../shared/ui/Campo';
import { Esqueleto } from '../../../shared/ui/Esqueleto';
import { MensajeDeError } from '../../../shared/ui/MensajeDeError';
import { NOMBRES_DIAS, ordenarDesdeLunes } from '../../storefront/horario-legible';
import {
  type ErroresPorCampo,
  erroresDelServidor,
  erroresDeZod,
  mensajeDeAccion,
} from '../errores-de-formulario';

type Borrador = Omit<PerfilRestaurante, 'abiertoAhora' | 'eslogan' | 'urlGoogleMaps'> & {
  eslogan: string;
  urlGoogleMaps: string;
};

function borradorDesde(perfil: PerfilRestaurante): Borrador {
  const { abiertoAhora: _calculado, ...datos } = perfil;
  return { ...datos, eslogan: datos.eslogan ?? '', urlGoogleMaps: datos.urlGoogleMaps ?? '' };
}

function guardarPerfil(perfil: unknown) {
  return pedirApi('/api/v1/admin/restaurante', perfilRestauranteSchema, {
    metodo: 'PUT',
    cuerpo: perfil,
  });
}

/** Ejemplo de precio con la moneda y el formato escritos (o null si no valen). */
function ejemploDePrecio(moneda: string, formato: string): string | null {
  try {
    return formatearPrecio('32000', moneda.toUpperCase(), formato);
  } catch {
    return null;
  }
}

const ZONAS_HORARIAS = (() => {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
})();

export function PaginaPerfilAdmin() {
  const perfil = useQuery(consultaPerfilRestaurante);

  if (perfil.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <span className="sr-only">Cargando el perfil…</span>
        <Esqueleto className="h-8 w-56" />
        <Esqueleto className="h-64" />
      </div>
    );
  }
  if (perfil.isError) {
    return <MensajeDeError error={perfil.error} alReintentar={() => void perfil.refetch()} />;
  }
  // El formulario toma una COPIA del perfil: el refresco automático de cada
  // minuto no borra lo que el dueño está escribiendo
  return <FormularioPerfil perfil={perfil.data} />;
}

function FormularioPerfil({ perfil }: { perfil: PerfilRestaurante }) {
  const consultas = useQueryClient();
  const [borrador, setBorrador] = useState<Borrador>(() => borradorDesde(perfil));
  const [errores, setErrores] = useState<ErroresPorCampo>({});

  const guardado = useMutation({
    mutationFn: guardarPerfil,
    onSuccess: (actualizado) => {
      consultas.setQueryData(consultaPerfilRestaurante.queryKey, actualizado);
      setBorrador(borradorDesde(actualizado)); // muestra lo normalizado (+57 300… → 57300…)
    },
    onError: (error) => setErrores(erroresDelServidor(error)),
  });

  const cambiar = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) => {
    setBorrador((actual) => ({ ...actual, [campo]: valor }));
    if (errores[campo]) setErrores({ ...errores, [campo]: undefined });
    guardado.reset();
  };

  const cambiarTurno = (diaSemana: number, cambios: Partial<Turno>) => {
    cambiar(
      'horarios',
      borrador.horarios.map((turno) =>
        turno.diaSemana === diaSemana ? { ...turno, ...cambios } : turno,
      ),
    );
  };

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    if (guardado.isPending) return;
    const validacion = perfilEntradaSchema.safeParse(borrador);
    if (!validacion.success) {
      setErrores(erroresDeZod(validacion.error));
      return;
    }
    setErrores({});
    guardado.mutate(validacion.data);
  };

  const campo = (nombre: keyof Borrador) => ({
    id: `perfil-${nombre}`,
    ...atributosDeError(`perfil-${nombre}`, errores[nombre]),
    className: claseDeCampo(errores[nombre]),
  });

  const ejemplo = ejemploDePrecio(borrador.monedaCodigo, borrador.formatoRegional);

  return (
    <form onSubmit={alEnviar} noValidate className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Perfil del restaurante</h1>
        <p className="text-sm text-stone-600">
          Lo que ven tus clientes en la tienda y el WhatsApp al que llegan los pedidos.
        </p>
      </div>

      <Seccion titulo="Datos del local">
        <Campo
          id="perfil-nombreComercial"
          etiqueta="Nombre comercial"
          error={errores.nombreComercial}
        >
          <input
            {...campo('nombreComercial')}
            value={borrador.nombreComercial}
            onChange={(evento) => cambiar('nombreComercial', evento.target.value)}
            maxLength={120}
          />
        </Campo>
        <Campo id="perfil-eslogan" etiqueta="Eslogan (opcional)" error={errores.eslogan}>
          <input
            {...campo('eslogan')}
            value={borrador.eslogan}
            onChange={(evento) => cambiar('eslogan', evento.target.value)}
            maxLength={255}
          />
        </Campo>
        <Campo
          id="perfil-telefonoWhatsapp"
          etiqueta="WhatsApp para pedidos"
          error={errores.telefonoWhatsapp}
          ayuda="Con el indicativo del país, por ejemplo +57 300 123 4567"
        >
          <input
            {...campo('telefonoWhatsapp')}
            value={borrador.telefonoWhatsapp}
            onChange={(evento) => cambiar('telefonoWhatsapp', evento.target.value)}
            type="tel"
            inputMode="tel"
          />
        </Campo>
        <Campo id="perfil-direccionTexto" etiqueta="Dirección" error={errores.direccionTexto}>
          <input
            {...campo('direccionTexto')}
            value={borrador.direccionTexto}
            onChange={(evento) => cambiar('direccionTexto', evento.target.value)}
            maxLength={255}
          />
        </Campo>
        <Campo
          id="perfil-urlGoogleMaps"
          etiqueta="Enlace de Google Maps (opcional)"
          error={errores.urlGoogleMaps}
        >
          <input
            {...campo('urlGoogleMaps')}
            value={borrador.urlGoogleMaps}
            onChange={(evento) => cambiar('urlGoogleMaps', evento.target.value)}
            type="url"
            inputMode="url"
          />
        </Campo>
      </Seccion>

      <Seccion titulo="Colores de la marca">
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ['colorPrimarioHex', 'Color principal'],
              ['colorAcentoHex', 'Color de acento'],
            ] as const
          ).map(([nombre, etiqueta]) => (
            <Campo key={nombre} id={`perfil-${nombre}`} etiqueta={etiqueta} error={errores[nombre]}>
              <div className="flex items-center gap-3">
                <input
                  {...campo(nombre)}
                  value={borrador[nombre].toLowerCase()}
                  onChange={(evento) => cambiar(nombre, evento.target.value.toUpperCase())}
                  type="color"
                  className="h-10 w-16 cursor-pointer rounded border border-stone-300"
                />
                <span
                  className="rounded-md px-3 py-1.5 text-sm font-medium"
                  style={{
                    backgroundColor: borrador[nombre],
                    color: colorDeTextoLegible(borrador[nombre]),
                  }}
                >
                  {borrador[nombre]} · Así se ve
                </span>
              </div>
            </Campo>
          ))}
        </div>
      </Seccion>

      <Seccion titulo="Región">
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo
            id="perfil-monedaCodigo"
            etiqueta="Moneda"
            error={errores.monedaCodigo}
            ayuda="Código de 3 letras: COP, USD, MXN…"
          >
            <input
              {...campo('monedaCodigo')}
              value={borrador.monedaCodigo}
              onChange={(evento) => cambiar('monedaCodigo', evento.target.value)}
              maxLength={3}
            />
          </Campo>
          <Campo
            id="perfil-formatoRegional"
            etiqueta="Formato regional"
            error={errores.formatoRegional}
            ayuda="Cómo se escriben los precios: es-CO, es-MX, en-US…"
          >
            <input
              {...campo('formatoRegional')}
              value={borrador.formatoRegional}
              onChange={(evento) => cambiar('formatoRegional', evento.target.value)}
              maxLength={35}
            />
          </Campo>
          <Campo
            id="perfil-zonaHoraria"
            etiqueta="Zona horaria"
            error={errores.zonaHoraria}
            ayuda="Con ella se calcula si el local está abierto"
          >
            <input
              {...campo('zonaHoraria')}
              value={borrador.zonaHoraria}
              onChange={(evento) => cambiar('zonaHoraria', evento.target.value)}
              list="zonas-horarias"
              maxLength={50}
            />
          </Campo>
          <datalist id="zonas-horarias">
            {ZONAS_HORARIAS.map((zona) => (
              <option key={zona} value={zona} />
            ))}
          </datalist>
        </div>
        <p className="text-sm text-stone-600" aria-live="polite">
          {ejemplo
            ? `Así se verá un precio: ${ejemplo}`
            : 'Revisa la moneda y el formato regional.'}
        </p>
      </Seccion>

      <Seccion titulo="Horario de atención">
        <p className="text-sm text-stone-600">
          Si la hora de cierre es menor que la de apertura, el turno termina en la madrugada del día
          siguiente (por ejemplo, 18:00 a 02:00).
        </p>
        {errores.horarios && <p className="text-sm text-rose-700">{errores.horarios}</p>}
        <div className="divide-y divide-stone-100 rounded-lg border border-stone-200">
          {ordenarDesdeLunes(borrador.horarios).map((turno) => {
            const dia = NOMBRES_DIAS[turno.diaSemana];
            const indice = borrador.horarios.findIndex((t) => t.diaSemana === turno.diaSemana);
            const error =
              errores[`horarios.${indice}.horaApertura`] ??
              errores[`horarios.${indice}.horaCierre`];
            return (
              <fieldset
                key={turno.diaSemana}
                className="flex flex-wrap items-center gap-3 px-3 py-2"
              >
                <legend className="sr-only">{dia}</legend>
                <span aria-hidden="true" className="w-24 font-medium">
                  {dia}
                </span>
                <label className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={turno.cerrado}
                    onChange={(evento) =>
                      cambiarTurno(turno.diaSemana, { cerrado: evento.target.checked })
                    }
                  />
                  Cerrado
                </label>
                <label className="flex items-center gap-1.5 text-sm">
                  Abre
                  <input
                    type="time"
                    aria-label={`Apertura del ${dia}`}
                    value={turno.horaApertura}
                    disabled={turno.cerrado}
                    onChange={(evento) =>
                      cambiarTurno(turno.diaSemana, { horaApertura: evento.target.value })
                    }
                    className="rounded border border-stone-300 px-2 py-1 disabled:opacity-40"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-sm">
                  Cierra
                  <input
                    type="time"
                    aria-label={`Cierre del ${dia}`}
                    value={turno.horaCierre}
                    disabled={turno.cerrado}
                    onChange={(evento) =>
                      cambiarTurno(turno.diaSemana, { horaCierre: evento.target.value })
                    }
                    className="rounded border border-stone-300 px-2 py-1 disabled:opacity-40"
                  />
                </label>
                {error && <p className="w-full text-sm text-rose-700">{error}</p>}
              </fieldset>
            );
          })}
        </div>
      </Seccion>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 bg-stone-50/95 px-4 py-3">
        {guardado.isError && (
          <p role="alert" className="mr-auto text-sm text-rose-700">
            {mensajeDeAccion(guardado.error)}
          </p>
        )}
        {Object.values(errores).some(Boolean) && !guardado.isError && (
          <p role="alert" className="mr-auto text-sm text-rose-700">
            Revisa los campos marcados.
          </p>
        )}
        {guardado.isSuccess && (
          <p role="status" className="mr-auto text-sm text-emerald-700">
            Cambios guardados. La tienda ya los muestra.
          </p>
        )}
        <button
          type="submit"
          disabled={guardado.isPending}
          className="rounded-md bg-primario px-5 py-2 font-medium text-sobre-primario hover:opacity-90 disabled:opacity-60"
        >
          {guardado.isPending ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}
