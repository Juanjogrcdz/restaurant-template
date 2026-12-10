import { Link } from 'react-router';

export function PaginaNoEncontrada() {
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Esta página no existe</h1>
      <p className="mt-2 text-stone-600">Puede que el enlace esté incompleto o haya cambiado.</p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-md bg-primario px-4 py-2 font-medium text-sobre-primario hover:opacity-90"
      >
        Ver el menú
      </Link>
    </main>
  );
}
