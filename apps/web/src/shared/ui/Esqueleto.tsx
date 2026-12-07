/**
 * SKELETON LOADER: la "silueta" gris de un contenido que aún no llega.
 * Como las sillas ya puestas en un salón antes de que lleguen los invitados:
 * el usuario ve la forma de la página y entiende que algo está cargando,
 * en vez de una pantalla en blanco que parece rota.
 */
export function Esqueleto({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`animate-pulse rounded-md bg-stone-200 ${className}`} />
  );
}
