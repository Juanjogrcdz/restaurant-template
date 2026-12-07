import { useTardanza } from './usar-tardanza';

/**
 * Mensaje amable para el cold start: el servidor gratuito puede tardar
 * 15–30 s en despertar. Solo aparece si la carga se demora (> 3 s), para no
 * molestar en las visitas normales.
 */
export function AvisoDeEspera({ cargando }: { cargando: boolean }) {
  const tarda = useTardanza(cargando, 3000);
  if (!tarda) return null;

  return (
    <p role="status" className="text-center text-sm text-stone-500">
      Estamos preparando todo, esto puede tardar unos segundos…
    </p>
  );
}
