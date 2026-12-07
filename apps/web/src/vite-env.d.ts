/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL pública de la API (ej. http://localhost:3000). Se "hornea" en el build. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
