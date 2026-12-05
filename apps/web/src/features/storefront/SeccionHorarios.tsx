import type { PerfilRestaurante } from '@restaurante/shared';
import { Esqueleto } from '../../shared/ui/Esqueleto';
import {
  describirTurno,
  diaDeLaSemanaEn,
  NOMBRES_DIAS,
  ordenarDesdeLunes,
} from './horario-legible';
import { Tarjeta } from './Tarjeta';

export function SeccionHorarios({ perfil }: { perfil: PerfilRestaurante | undefined }) {
  if (!perfil) {
    return (
      <Tarjeta titulo="Horarios">
        <div className="space-y-2">
          {Array.from({ length: 7 }, (_, i) => (
            <Esqueleto key={i} className="h-5 w-full" />
          ))}
        </div>
      </Tarjeta>
    );
  }

  const hoy = diaDeLaSemanaEn(new Date(), perfil.zonaHoraria);

  return (
    <Tarjeta titulo="Horarios">
      <dl className="divide-y divide-stone-100 text-sm">
        {ordenarDesdeLunes(perfil.horarios).map((turno) => {
          const esHoy = turno.diaSemana === hoy;
          return (
            <div
              key={turno.diaSemana}
              className={`flex justify-between gap-4 rounded-md px-2 py-1.5 ${
                esHoy ? 'bg-primario/10 font-semibold' : ''
              }`}
            >
              <dt>
                {NOMBRES_DIAS[turno.diaSemana]}
                {esHoy && <span className="sr-only"> (hoy)</span>}
              </dt>
              <dd className={turno.cerrado ? 'text-stone-400' : ''}>{describirTurno(turno)}</dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-3 text-xs text-stone-500">
        Hora local del restaurante ({perfil.zonaHoraria}).
      </p>
    </Tarjeta>
  );
}
