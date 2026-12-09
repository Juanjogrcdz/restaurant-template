# Tecnologías del proyecto

Este documento resume las tecnologías de **restaurant-template** y por qué se eligió cada una.
Las decisiones de arquitectura en detalle están en [ESPECIFICACION.md](./ESPECIFICACION.md) (sección de ADRs).

## Arquitectura

| Decisión | Por qué |
|---|---|
| **Monolito modular** | Un solo despliegue, simple y barato de operar, con módulos de fronteras claras (`restaurante`, `catalogo`, `pedidos`) que podrían separarse si el proyecto lo requiere. |
| **Vertical Slice Architecture** | Cada funcionalidad (`obtener-perfil-restaurante`, `listar-menu-publico`) contiene todo lo que necesita: ruta, validación, consulta y pruebas. Agregar una funcionalidad no obliga a tocar capas compartidas. |
| **Contratos entre módulos** | Un módulo solo puede usar a otro a través de su carpeta `contracts/`. ESLint (`no-restricted-imports`) lo verifica y no existen llaves foráneas entre tablas de módulos distintos. |
| **Monorepo** | `apps/api`, `apps/web` y `packages/shared` en un solo repositorio, para compartir tipos y esquemas entre backend y frontend sin publicar paquetes. |

## Fundamentos

| Tecnología | Versión | Por qué |
|---|---|---|
| **TypeScript** | 6.0 | Un solo lenguaje en todo el proyecto, con tipos compartidos entre API y web. Modo estricto (`strict`, `noUncheckedIndexedAccess`) para detectar errores al compilar (ADR-11). |
| **Node.js** | 22 | Entorno de ejecución de la API y de las herramientas de desarrollo. |
| **pnpm workspaces** | 10 | Gestión del monorepo: instalación rápida, sin duplicar dependencias y estricta con las dependencias no declaradas. |

## Backend (`apps/api`)

| Tecnología | Versión | Por qué |
|---|---|---|
| **Fastify** | 5 | Framework HTTP rápido con buen soporte de TypeScript y logs estructurados (pino) incluidos. La fábrica `construirApp({ db })` permite inyectar la base de datos en las pruebas. |
| **PostgreSQL** | 17 | Base de datos relacional robusta y gratuita. `NUMERIC` para dinero exacto, `TIMESTAMPTZ` para fechas con zona horaria y restricciones `CHECK` como última línea de defensa ante datos inválidos. |
| **Drizzle ORM + drizzle-kit** | 0.45 | Esquema y consultas con tipos fuertes y sintaxis cercana a SQL. drizzle-kit genera migraciones SQL versionadas, que nunca se editan una vez aplicadas (solo se agregan nuevas). |
| **postgres.js** | — | Driver de PostgreSQL ligero y rápido, usado por Drizzle. |
| **Argon2id** | — | Hash de contraseñas recomendado por OWASP, resistente a ataques por fuerza bruta y por GPU. |

## Contratos compartidos (`packages/shared`)

| Tecnología | Versión | Por qué |
|---|---|---|
| **Zod** | 4 | Validación en tiempo de ejecución y tipos de TypeScript a partir de una sola definición. Los mismos esquemas son el contrato HTTP: la API los usa para responder y la web para validar cada respuesta. Los montos de dinero viajan como texto decimal para evitar errores de punto flotante. El JSON de la API usa camelCase (ADR-13). |

## Frontend (`apps/web`)

| Tecnología | Versión | Por qué |
|---|---|---|
| **React** | 19 | Librería de interfaces más usada del mercado y con el ecosistema más grande. Componentes organizados por funcionalidad (`features/menu`, `features/storefront`). |
| **Vite** | 8 | Servidor de desarrollo instantáneo y build de producción optimizado. Incluye una guardia que hace fallar el build si React se empaqueta en modo desarrollo. |
| **Tailwind CSS** | 4 | Estilos con utilidades y CSS final mínimo. Los colores semánticos (`bg-primario`, `bg-acento`) se conectan a variables CSS que se llenan desde la base de datos: es la base del tema *white-label*. |
| **TanStack Query** | 5 | Caché, reintentos y estados de carga de los datos de la API. Reintentos con espera exponencial (1–16 s) solo para errores pasajeros, para tolerar el *cold start* del hosting gratuito; `keepPreviousData` para que el menú no desaparezca al cambiar de filtro. |
| **APIs nativas** | — | `Intl.NumberFormat` muestra los precios en la moneda y el formato regional del restaurante, no del visitante (ADR-14). `localStorage` guarda en caché el tema, validado con Zod, para evitar el parpadeo de colores en visitas repetidas. El texto sobre los colores de marca se elige según el contraste WCAG. |

## Calidad

| Tecnología | Versión | Por qué |
|---|---|---|
| **Vitest** | 5 | Ejecutor de pruebas integrado con Vite. Tres proyectos (`shared`, `api`, `web`) en un solo comando. Las pruebas de integración corren dentro de una transacción que se revierte al terminar. |
| **Testing Library + jsdom** | 16 | Pruebas de componentes desde la perspectiva del usuario (textos, roles y botones visibles), no de la estructura interna. jsdom simula el navegador. |
| **ESLint + typescript-eslint** | — | Detección de errores con información de tipos (por ejemplo, promesas sin manejar) y verificación automática de las fronteras entre módulos. |
| **Prettier** | 3 | Formato de código uniforme y automático, verificado en el CI. |

**Tipos de prueba:** unitarias (dominio y utilidades), de integración (API con PostgreSQL real vía `app.inject()`) y de componentes (la tienda contra una API simulada). La efectividad de las pruebas se valida con *mutation testing* manual.

## Infraestructura

| Tecnología | Por qué |
|---|---|
| **Docker + Docker Compose** | Entorno idéntico en cualquier máquina. PostgreSQL local con un comando; imágenes multi-etapa sobre Alpine, ligeras y sin usuario root. |
| **nginx** | Sirve los archivos estáticos generados por `vite build` en producción. |
| **GitHub Actions** | CI en cada push y pull request: lint, formato, tipos, migraciones, seed, pruebas y build, más la construcción de las imágenes Docker con pruebas de humo. |

## Principios detrás de las decisiones

1. **Detectar errores lo antes posible:** tipos al escribir, lint al guardar, Zod en las fronteras, `CHECK` en la base de datos y el CI antes de cada merge.
2. **Una sola fuente de verdad:** esquemas compartidos como contrato y configuración del restaurante en la base de datos, nunca en el código.
3. **Pensado para el cliente real:** hosting gratuito (con *cold start*), visitantes en celulares con redes lentas, y una moneda y una marca propias de cada restaurante.