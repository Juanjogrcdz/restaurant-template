# Restaurant Template

[![CI](https://github.com/Juanjogrcdz/restaurant-template/actions/workflows/ci.yml/badge.svg)](https://github.com/Juanjogrcdz/restaurant-template/actions/workflows/ci.yml)

Plantilla web **white-label** para restaurantes: menú en línea, pedidos que se confirman por WhatsApp y un panel para atenderlos. Un mismo código sirve a cualquier restaurante: nombre, colores, moneda, zona horaria, horarios y menú salen de la base de datos, no del código.

**Stack:** TypeScript · Fastify · PostgreSQL + Drizzle ORM · React + Vite · TanStack Query · Tailwind CSS · Zod · Vitest · Docker · pnpm workspaces
**Arquitectura:** Monolito Modular + Vertical Slice Architecture · **Costo de operación:** $0 USD/mes (Vercel + Render + Neon, planes gratuitos)

| Documento | Contenido |
|---|---|
| [`docs/ESPECIFICACION.md`](docs/ESPECIFICACION.md) | La fuente de verdad: modelo de datos, slices, permisos y las 23 decisiones de arquitectura (ADR) |
| [`docs/TECNOLOGIAS.md`](docs/TECNOLOGIAS.md) | Qué tecnologías se usan y por qué |
| [`docs/ESPECIFICACION_APP.md`](docs/ESPECIFICACION_APP.md) | En planeación: la app de gestión interna (salón, uniones de mesas y reservas en tiempo real) |
| [`docs/MANUAL_USUARIO.md`](docs/MANUAL_USUARIO.md) | Cómo se usa: hacer un pedido (clientes) y el panel de administración (dueño) |

---

## Qué hace

**Para el cliente del restaurante** (sin cuenta, sin instalar nada):

- Ve el menú por categorías, filtra por etiquetas (vegetariano, picante…) y sabe si el local está abierto **ahora**, en la hora del restaurante.
- Arma su pedido (domicilio o para recoger) y lo confirma por WhatsApp con un mensaje ya escrito.
- Sigue el estado de su pedido con un enlace (`/pedido/PED-7K3QX`).

**Para el restaurante** (`/admin`):

- **Pedidos:** la lista se actualiza sola; cada pedido muestra solo los botones válidos según su estado.
- **Catálogo:** categorías, platos, precios y "agotado" con un clic.
- **Perfil:** nombre, colores, WhatsApp, moneda, zona horaria y horarios (incluso los que cruzan la medianoche).
- **Equipo:** roles ADMIN y OPERADOR, desactivar a alguien sin borrarlo, restablecer contraseñas.
- **Sesión:** vence en el próximo corte (12 a. m. o 12 p. m.), "cerrar en todos los dispositivos" y "cambiar mi contraseña".

---

## Arquitectura

### En producción

El navegador habla **solo con Vercel**. Vercel sirve la web y reenvía `/api/*` a la API en Render, que usa PostgreSQL en Neon.

```mermaid
flowchart LR
    N["Navegador<br/>cliente o restaurante"] -->|"HTTPS, un solo dominio"| V["Vercel<br/>web estática (React)"]
    V -->|"/api/* + encabezado secreto"| R["Render<br/>API Fastify (Docker)"]
    R -->|"SQL sobre TLS"| P[("Neon<br/>PostgreSQL 17")]
    N -.->|"wa.me (confirmar pedido)"| W["WhatsApp"]
```

¿Por qué el reenvío? La sesión del panel vive en una cookie `HttpOnly` con `SameSite=Strict`: si la web y la API estuvieran en dominios distintos, el navegador no la enviaría. Con el reenvío todo es "el mismo sitio", no hace falta CORS y la cookie sigue protegida contra CSRF. El encabezado secreto permite a la API confiar en la IP real del visitante para limitar intentos por persona ([ADR-15 y ADR-23](docs/ESPECIFICACION.md#8-registro-de-decisiones-de-arquitectura-adr)). En desarrollo, el proxy de Vite hace lo mismo; en Docker, nginx.

### Por dentro: monolito modular + slices verticales

Un solo despliegue, dividido en **módulos** dueños de sus tablas. Cada funcionalidad es un **slice**: una carpeta con su ruta, validación, consulta y pruebas.

```mermaid
flowchart TB
    subgraph API["apps/api (un solo proceso)"]
        direction LR
        REST["restaurante<br/>perfil, horarios"]
        CAT["catalogo<br/>categorías, platos"]
        PED["pedidos<br/>crear, estados"]
        SEG["seguridad<br/>sesión, usuarios"]
    end
    PED -->|"contrato: ¿está abierto?"| REST
    PED -->|"contrato: precios vigentes"| CAT
    REST & CAT & PED -->|"contrato: exigirRol()"| SEG
    SEG -->|"contrato: zona horaria<br/>(vencimiento de la sesión)"| REST
    SH["packages/shared<br/>esquemas Zod, máquina de estados, dinero"]
    SH --- API
    SH --- WEB["apps/web<br/>React"]
```

- Un módulo usa a otro **solo** por su carpeta `contracts/`. ESLint lo verifica y el CI falla si alguien lo rompe.
- No hay llaves foráneas entre tablas de módulos distintos (ADR-03): los módulos podrían separarse algún día.
- `packages/shared` es el idioma común: la API y la web validan con **los mismos** esquemas Zod.

### Un pedido, de principio a fin

```mermaid
sequenceDiagram
    actor C as Cliente
    participant W as Web
    participant A as API
    participant DB as PostgreSQL
    C->>W: Arma el pedido y confirma
    W->>A: POST /api/v1/pedidos (platos + cantidades, sin precios)
    A->>A: ¿Abierto ahora? (hora del restaurante)
    A->>DB: Precios vigentes, total y código corto aleatorio
    A-->>W: 201 { codigo, whatsappUrl }
    W->>C: Abre WhatsApp con el mensaje escrito
    Note over A,DB: El restaurante lo atiende en /admin/pedidos
    C->>W: /pedido/PED-7K3QX
    W->>A: GET /api/v1/pedidos/PED-7K3QX
    A-->>W: Estado (sin datos personales)
```

El navegador **nunca envía precios**: la API los toma de la base de datos. Nadie puede pedir un plato a $1 editando la petición.

### Estados del pedido

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE_PAGO
    PENDIENTE_PAGO --> EN_PROCESO
    PENDIENTE_PAGO --> PAGADO
    PENDIENTE_PAGO --> CANCELADO
    EN_PROCESO --> PAGADO
    EN_PROCESO --> CANCELADO
    PAGADO --> ENTREGADO
    ENTREGADO --> [*]
    CANCELADO --> [*]
```

La máquina vive en `packages/shared`: la API la aplica y la web solo dibuja los botones válidos. Si dos personas cambian el mismo pedido a la vez, gana la primera y la otra ve el estado real (concurrencia optimista, ADR-20).

---

## Decisiones de arquitectura destacadas

Las 23 están en la [especificación](docs/ESPECIFICACION.md#8-registro-de-decisiones-de-arquitectura-adr), cada una con su contexto y sus consecuencias. Algunas:

| ADR | Decisión | Por qué |
|---|---|---|
| 01 | Zona horaria del restaurante (IANA) | Los servidores corren en UTC: "¿está abierto?" sería incorrecto |
| 02 | Código de pedido corto y aleatorio | Uno secuencial permitiría ver pedidos ajenos (IDOR) |
| 04 | Dinero en unidades mínimas enteras | `0.1 + 0.2 ≠ 0.3` en punto flotante |
| 14 | Formato regional del restaurante | Un restaurante de Bogotá cobra "$ 32.000" aunque lo visite un turista |
| 15 | Sesión en cookie `HttpOnly` + mismo sitio | Un script inyectado no puede robar la sesión |
| 18 | Revocación de sesiones por versión | "Cerrar en todos los dispositivos" y desactivar a un empleado surten efecto de inmediato |
| 20 | Concurrencia optimista en los estados | Evita cancelar un pedido que la cocina ya estaba preparando |
| 21 | Paginación por cursor | Un pedido nuevo no desordena la lista mientras se lee |
| 23 | Proxy de Vercel con encabezado secreto | Cookie protegida y límite de intentos por visitante real |

---

## Seguridad

- **Contraseñas** con Argon2id (parámetros OWASP) y política NIST: mínimo 12 caracteres, sin reglas de "una mayúscula y un símbolo".
- **Login:** mismo mensaje y mismo tiempo de respuesta si el email no existe, y límite de intentos por IP.
- **Sesión:** JWT firmado en cookie `HttpOnly` + `Secure` + `SameSite=Strict`. En cada petición se revisa en la base de datos que la cuenta siga activa y que el pase sea de la versión vigente.
- **Permisos** por rol con una **auditoría permanente**: la prueba descubre todas las rutas del panel al arrancar la app y falla si alguna no declaró quién puede usarla.
- **Límite de solicitudes** por usuario (con sesión) o por IP. `TRUST_PROXY` solo con direcciones concretas, nunca `true`.
- **Validación** con Zod en la frontera y restricciones `CHECK` en PostgreSQL (defensa en profundidad).
- **Privacidad:** los logs no guardan la query de la URL (búsquedas con nombres de clientes) y los errores de base de datos no se registran con los datos de la fila.
- **Encabezados:** `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, y `Cache-Control: no-store` en todo el panel.

## Calidad

- **Más de 700 pruebas:** unitarias, de integración con PostgreSQL real (cada una en una transacción que se descarta), de componentes React y de arquitectura. Incluyen condiciones de carrera reproducidas de forma determinista.
- **Pruebas de mutación manuales ("sabotajes"):** se rompe el código a propósito y se comprueba que alguna prueba falle. Si no falla, falta una prueba.
- **CI en cada push y PR:** lint (incluidas las fronteras entre módulos), formato, tipos estrictos, migraciones, seed, pruebas, build e imágenes Docker con prueba de humo. `main` está protegida: solo entra código por PR con el CI en verde.
- **Accesibilidad:** formularios con errores anunciados a lectores de pantalla, navegación por teclado y revisiones con axe.

---

## Desarrollo local

### Requisitos

- [Node.js 22 LTS](https://nodejs.org). Trae `corepack`, que activa la versión correcta de pnpm.
- [Docker Desktop](https://www.docker.com/products/docker-desktop). En Windows requiere WSL2.

### Inicio rápido

```bash
corepack enable          # una sola vez por equipo
pnpm install
cp .env.example .env     # configuración local (no se versiona)
pnpm db:up               # PostgreSQL en Docker
pnpm db:setup            # migraciones + datos demo
pnpm dev                 # API en :3000 y web en :5173
```

- Tienda: <http://localhost:5173>
- Panel: <http://localhost:5173/admin>
- Salud de la API: <http://localhost:3000/api/v1/salud>

Usuarios demo del panel (definidos en `.env`): `admin@demo.com` / `Admin-demo-2026` (ADMIN) y `operador@demo.com` / `Operador-demo-2026` (OPERADOR). Mínimo 12 caracteres, la misma regla del panel.

### Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | API y web en modo desarrollo (recarga al guardar) |
| `pnpm test` | Pruebas unitarias, de integración y de arquitectura (requiere `pnpm db:up`) |
| `pnpm lint` | Calidad de código y fronteras entre módulos |
| `pnpm format` | Formatea el código con Prettier |
| `pnpm typecheck` | Verificación de tipos en modo estricto |
| `pnpm build` | Build de producción |
| `pnpm db:up` / `pnpm db:down` | Enciende / apaga PostgreSQL (los datos se conservan) |
| `pnpm db:generate` | Genera una migración a partir de cambios en el esquema |
| `pnpm db:migrate` | Aplica las migraciones pendientes |
| `pnpm db:seed` | ⚠️ Borra la base de datos y carga los datos demo |
| `pnpm db:studio` | Explorador visual de la base de datos |
| `docker compose --profile completo up --build` | Sistema completo en contenedores (simula producción) |

### Estructura

```text
restaurant-template/
├── apps/
│   ├── api/                      # Fastify (Docker en Render)
│   │   └── src/
│   │       ├── modules/          # restaurante · catalogo · pedidos · seguridad
│   │       │   └── <módulo>/
│   │       │       ├── features/ # un slice por carpeta: ruta + validación + consulta + pruebas
│   │       │       ├── contracts/# lo ÚNICO que otros módulos pueden usar
│   │       │       └── domain/   # reglas puras (horarios, mensaje de WhatsApp...)
│   │       ├── db/               # esquema Drizzle, migraciones, seed (datos-demo.ts)
│   │       └── shared/           # configuración, conexión, errores, utilidades de prueba
│   └── web/                      # React + Vite (estática en Vercel)
│       ├── src/features/         # storefront · menu · carrito · pedido · admin
│       ├── vercel.json           # reenvío /api, encabezados de seguridad y caché
│       └── nginx.conf            # lo mismo, para Docker
├── packages/shared/              # Zod, máquina de estados, dinero: el idioma común
├── render.yaml                   # la API en Render, como código
├── docker-compose.yml
└── docs/                         # especificación y tecnologías
```

---

## Despliegue ($0 USD/mes)

Tres servicios gratuitos. Cada uno guarda un secreto distinto y **ninguno vive en el repositorio**.

| Pieza | Servicio | Configuración en el repo |
|---|---|---|
| Base de datos | [Neon](https://neon.tech) (PostgreSQL) | — |
| API | [Render](https://render.com) (Docker) | [`render.yaml`](render.yaml) |
| Web | [Vercel](https://vercel.com) | [`apps/web/vercel.json`](apps/web/vercel.json) |

Antes de empezar, genera el **secreto del proxy**, el que comparten Vercel y Render (ADR-23):

```bash
openssl rand -base64 48
```

En PowerShell: `$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)`

### 1. Base de datos en Neon

1. Crea un proyecto con PostgreSQL 17, en la región **AWS us-east-1** (la misma de la API).
2. Copia la *connection string* (`postgresql://…neon.tech/neondb?sslmode=require`).
3. Desde tu equipo, crea las tablas y carga los datos iniciales **una sola vez**:

   ```bash
   DATABASE_URL="postgresql://…neon.tech/neondb?sslmode=require" pnpm db:setup
   ```

   En PowerShell:

   ```powershell
   $env:DATABASE_URL="postgresql://…neon.tech/neondb?sslmode=require"; pnpm db:setup; Remove-Item Env:DATABASE_URL
   ```

   La variable de la terminal tiene prioridad sobre la del `.env`, así que tu base local no se toca.

   Antes, cambia en tu `.env` `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` por los reales. ⚠️ `db:seed` borra todo: no lo vuelvas a correr contra producción.

### 2. API en Render

1. **New → Blueprint** → elige este repositorio. Render lee [`render.yaml`](render.yaml).
2. Te pedirá tres valores:
   - `DATABASE_URL`: la de Neon.
   - `PROXY_SECRETO`: el que generaste.
   - `CORS_ORIGINS`: la dirección de la web, que tendrás en el paso 3. Si aún no la sabes, pon una provisional y cámbiala después.

   `SESION_SECRETO` lo genera Render solo.
3. Al arrancar, el contenedor aplica las migraciones pendientes y solo entonces inicia el servidor. Si una migración falla, el despliegue falla y sigue la versión anterior.
4. Comprueba `https://<tu-api>.onrender.com/api/v1/salud`.

Los siguientes despliegues son automáticos con cada push a `main`, **solo si el CI pasó**.

### 3. Web en Vercel

1. **Add New → Project** → importa el repositorio con **Root Directory** `apps/web`. El framework (Vite) y los comandos ya vienen en [`vercel.json`](apps/web/vercel.json).
2. Variables de entorno:

   | Variable | Valor |
   |---|---|
   | `API_ORIGEN` | `https://<tu-api>.onrender.com` (sin `/` final) |
   | `PROXY_SECRETO` | el MISMO de Render |
   | `VITE_API_URL` | no la crees (o déjala vacía) |

   Si falta alguna o está mal escrita, el build falla con un mensaje que dice cuál ([`despliegue/verificar-variables.mjs`](apps/web/despliegue/verificar-variables.mjs)). Así no queda una web publicada sin API.
3. Copia la dirección de la web en `CORS_ORIGINS` de Render.

### 4. Verificar

- Abre la tienda y el panel (`/admin`), inicia sesión y **cambia la contraseña** desde "Cambiar mi contraseña".
- **IP real:** en los logs de Render, la línea `incoming request` del login debe mostrar **tu** IP pública en `remoteAddress`: ni `127.0.0.1` (el proxy local de Render), ni una de Vercel, ni una de Cloudflare (`104.x`, `172.64–71.x`). La API la toma de `x-vercel-forwarded-for` (por Vercel, con la pulsera) o de `cf-connecting-ip` (directo); ver ADR-23.
- **Primera visita del día:** el plan gratuito de Render duerme la API tras 15 minutos sin visitas y tarda cerca de un minuto en despertar. La web muestra esqueletos de carga mientras tanto.

---

## Adaptarlo a otro restaurante

1. **Datos iniciales:** edita [`apps/api/src/db/seed/datos-demo.ts`](apps/api/src/db/seed/datos-demo.ts) (nombre, menú, horarios, colores). Es el único archivo con datos de un negocio.
2. Despliega siguiendo la guía anterior.
3. El restaurante administra el resto desde su panel: menú, precios, horarios, colores, WhatsApp y su equipo.

Fuera del alcance de V1 (ver la especificación): cuentas de clientes, pagos en línea y la API oficial de WhatsApp Business.
