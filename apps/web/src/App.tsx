// Componente temporal (Fase 0, parte 1): solo comprueba que la web consume el
// paquete compartido. En la Fase 1 se reemplaza por la tienda pública.
import { TIPOS_ENTREGA } from '@restaurante/shared';

export function App() {
  return (
    <main>
      <h1>Monorepo funcionando</h1>
      <p>Tipos de entrega desde @restaurante/shared:</p>
      <ul>
        {TIPOS_ENTREGA.map((tipo) => (
          <li key={tipo}>{tipo}</li>
        ))}
      </ul>
    </main>
  );
}
