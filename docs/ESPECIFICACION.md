# Especificación Arquitectónica y Guía de Desarrollo — Plantilla Web para Restaurante (V1.7)

> **Fuente única de verdad** técnica, funcional y arquitectónica del proyecto.
> **Roles:** el usuario es el **Arquitecto de Software** (planeación, revisión de código, control de límites entre módulos, mantenimiento y escalabilidad). La IA actúa como **Desarrollador Senior Full-Stack** e implementa paso a paso bajo sus instrucciones, respetando las reglas de arquitectura, contratos y alcance aquí definidos.

## Historial de versiones

| Versión | Cambios |
|---|---|
| V1.0 | Especificación inicial. |
| V1.4 | JSON de la API en camelCase (`abiertoAhora`); la base de datos sigue en snake_case (ADR-13). |
| V1.5 | Formato regional del restaurante (`formato_regional`, BCP 47): los precios se muestran como en el país donde se cobra, no según el navegador del visitante (ADR-14). |
| V1.6 | Revocación de sesiones: `usuarios_admin.activo` y `version_sesion`; "Cerrar sesión" cierra solo el dispositivo y `POST /api/v1/auth/logout/todos` cierra todos; el rol se lee de la base de datos en cada petición (ADR-18). Nuevo slice #12 gestionar-usuarios (ADR-19). Cambio de estado con concurrencia optimista (ADR-20). Lista de pedidos paginada por cursor y logs sin la query de la URL (ADR-21). Límite de solicitudes por usuario en el panel (ADR-22). |
| V1.7 | Despliegue: la web en Vercel reenvía `/api/*` a la API en Render (`vercel.json`), con un encabezado secreto que permite a la API usar la IP real del visitante (`x-vercel-forwarded-for`; directo, `cf-connecting-ip` de Cloudflare, que protege a Render); caché de Vercel apagado para la API; `PORT` de la plataforma como respaldo de `API_PORT` (ADR-23). `render.yaml` con migraciones al arrancar. Nuevo slice #13 cambiar-contrasena-propia. El panel abre en Pedidos. Hora de vencimiento de la sesión con el formato regional del restaurante. |
| V1.3 | TypeScript 6 por compatibilidad con ESLint · fronteras entre módulos verificadas por ESLint · Prettier (ADR-11 y ADR-12). |
| V1.2 | Fechas `TIMESTAMPTZ`, email único sin distinguir mayúsculas y restricciones `CHECK` (ADR-09 y ADR-10). |
| V1.1 | Zona horaria configurable y horarios que cruzan medianoche · código corto alfanumérico no adivinable · sin FK entre módulos · dinero en unidades mínimas enteras · bloqueo de pedidos con el local cerrado · estado `ENTREGADO` · matriz de permisos por rol · etiquetas gestionadas solo por seed · rate limiting · tests de integración · CI · caché de tema · pnpm. Ver §8. |

---

## 1. Contexto del Proyecto y Objetivos

### 1.1 Propósito del producto
Aplicación web **White-Label (Single-Tenant Configurable)** para restaurantes, diseñada como plantilla reutilizable y profesional para portafolio en GitHub. El motor de software está desacoplado de los datos de un negocio específico: al cambiar la configuración, el tema visual y los datos semilla (seed), la plantilla se adapta a cualquier restaurante **sin modificar el código fuente**.

### 1.2 Escala y restricciones operativas
- **Tráfico estimado:** máximo ~100 usuarios diarios, pico de ~30 simultáneos.
- **Presupuesto:** objetivo $0 USD/mes en desarrollo y demostración (capas gratuitas), con capacidad de migrar a un servidor de ~$5–7 USD/mes sin cambiar código.
- **Pagos (V1):** no se procesan pagos en línea. El cliente arma su pedido, el sistema lo registra con un código corto y redirige a WhatsApp con el resumen prellenado. El personal cobra por fuera y actualiza el estado desde el panel administrativo.

### 1.3 Alcance V1 vs. V2
- **V1 (actual):** información institucional, horarios, menú filtrable, carrito en navegador, pedidos con código corto + WhatsApp, consulta pública de estado y panel administrativo protegido.
- **App de gestión interna (en planeación):** salón en tiempo real, uniones de mesas y reservas, como APK. Se especifica aparte en [`ESPECIFICACION_APP.md`](ESPECIFICACION_APP.md) (módulo `mesas`, slices #14–#20, ADR 24–29).
- **V2 (NO implementar):** cuentas de clientes, autenticación de comensales, gustos/alergias y recomendaciones por etiquetas e historial. En V1 solo existen los ganchos: `pedidos.cliente_id` (nullable) y `etiquetas`.

---

## 2. Arquitectura: Monolito Modular + Vertical Slice Architecture (VSA)

### 2.1 Justificación
Se descartan microservicios (sobreingeniería para el tráfico esperado) y el monolito en capas acoplado al ORM.

- **Nivel macro — Monolito Modular:** módulos de negocio independientes (`restaurante`, `catalogo`, `pedidos`, `seguridad`) en un mismo repositorio y despliegue. Cada módulo es dueño exclusivo de sus tablas.
- **Nivel micro — Vertical Slices:** dentro de cada módulo, el código se agrupa por caso de uso (`features/<slice>/`), no por capas técnicas. Cada slice encapsula validación, lógica y acceso a datos.
- **Relación con Hexagonal:** Hexagonal aplica puertos y adaptadores de forma uniforme; VSA **dosifica el rigor**: slices de lectura directos y sin boilerplate, dominio estricto y puro solo donde hay reglas críticas (máquina de estados, totales, códigos, horarios).

### 2.2 Invariantes arquitectónicas (obligatorias)
1. **Aislamiento de datos entre módulos:** ningún módulo consulta ni hace `JOIN` sobre tablas de otro módulo. La comunicación se hace mediante funciones públicas en la carpeta `contracts/` del módulo dueño (ej. `catalogoContract.obtenerPlatosPorIds(ids)`, `restauranteContract.estaAbiertoAhora()`).
2. **Sin llaves foráneas entre módulos (V1.1):** las FK solo existen *dentro* de un módulo. Las referencias entre módulos se guardan como identificadores simples (ver ADR-03).
3. **Validación de precios en servidor:** el frontend envía solo IDs de platos y cantidades. El backend obtiene precios y disponibilidad vigentes desde `catalogo`.
4. **Congelamiento histórico:** `detalle_pedidos` guarda `nombre_plato_historico` y `precio_unitario_historico`; los cambios del menú no alteran pedidos pasados.
5. **Doble identificador de pedido:** `id` técnico (UUID) + `codigo_corto` legible, único y **no adivinable** (ver §4.3 y ADR-02).
6. **Dinero en unidades mínimas enteras (V1.1):** la base de datos almacena `NUMERIC(10,2)`; el dominio opera **siempre** con enteros en unidades mínimas (centavos). La conversión ocurre solo en la frontera (repositorio/serialización). Prohibido sumar o multiplicar dinero con `number` decimal (ver ADR-04).
7. **Carrito efímero:** el carrito vive en `localStorage`; solo se escribe en PostgreSQL al confirmar el pedido.
8. **Cero datos quemados:** nombre, eslogan, WhatsApp, dirección, mapa, horarios, zona horaria, moneda y colores vienen de la base de datos/configuración, nunca fijos en JSX ni rutas.

---

## 3. Pila Tecnológica y Estructura del Monorepo

### 3.1 Stack
| Área | Tecnología |
|---|---|
| Monorepo | **pnpm workspaces** (V1.1) |
| Lenguaje | TypeScript 6 `"strict": true` de extremo a extremo (ADR-11) |
| Calidad de código | ESLint (`typescript-eslint` con reglas que usan tipos) + Prettier; las fronteras entre módulos se verifican con ESLint (ADR-12) |
| Backend (`apps/api`) | Node.js LTS + Fastify |
| Base de datos / ORM | PostgreSQL + Drizzle ORM |
| Contratos (`packages/shared`) | Zod (esquemas y tipos compartidos) |
| Frontend (`apps/web`) | React + Vite + Tailwind CSS (variables CSS para temas) |
| Seguridad transversal | `@fastify/rate-limit`, bcrypt/argon2, JWT o cookie HTTP-Only |
| Pruebas | Vitest: unitarias de dominio + **integración de endpoints con `fastify.inject()`** contra PostgreSQL de pruebas (V1.1) |
| Integración continua | **GitHub Actions**: lint, typecheck y tests en cada push/PR (V1.1) |
| Contenedores locales | Docker Compose (PostgreSQL + API + Web) + `.env.example` |

### 3.2 Estructura de directorios
```text
restaurant-template/
├── .github/workflows/ci.yml           # (V1.1) Lint + typecheck + tests
├── docker-compose.yml
├── .env.example
├── package.json
├── pnpm-workspace.yaml                # (V1.1)
├── README.md
├── docs/
│   └── ESPECIFICACION.md              # Este documento
│
├── packages/
│   └── shared/src/
│       ├── schemas/                   # Zod: restaurante, catalogo, pedidos, auth
│       └── types/                     # EstadoPedido, TipoEntrega, Rol...
│
├── apps/
│   ├── api/src/
│   │   ├── db/
│   │   │   ├── schema/                # Tablas Drizzle agrupadas por módulo
│   │   │   ├── migrations/
│   │   │   └── seed/
│   │   │       ├── datos-demo.ts  # Datos del restaurante (único archivo a cambiar por cliente)
│   │   │       └── seed.ts        # Lógica genérica del seed (reinicia y llena la BD)
│   │   ├── modules/
│   │   │   ├── restaurante/
│   │   │   │   ├── features/
│   │   │   │   │   ├── obtener-perfil-restaurante/
│   │   │   │   │   └── actualizar-perfil-restaurante/
│   │   │   │   ├── contracts/         # (V1.1) estaAbiertoAhora(), obtenerDatosContacto()
│   │   │   │   └── domain/            # Cálculo abierto/cerrado con zona horaria
│   │   │   ├── catalogo/
│   │   │   │   ├── features/
│   │   │   │   │   ├── listar-menu-publico/
│   │   │   │   │   ├── gestionar-categorias/
│   │   │   │   │   ├── crear-o-editar-plato/
│   │   │   │   │   └── alternar-disponibilidad-plato/
│   │   │   │   └── contracts/         # obtenerPlatosPorIds()
│   │   │   ├── pedidos/
│   │   │   │   ├── features/
│   │   │   │   │   ├── crear-pedido/
│   │   │   │   │   ├── consultar-estado-pedido/
│   │   │   │   │   ├── listar-pedidos-operacion/
│   │   │   │   │   └── cambiar-estado-pedido/
│   │   │   │   └── domain/            # Máquina de estados, totales, generador de código, builder WhatsApp
│   │   │   └── seguridad/
│   │   │       ├── features/iniciar-sesion-admin/
│   │   │       └── middleware/        # Autenticación + autorización por rol
│   │   ├── shared/                    # Conexión DB, errores, logger, rate limit
│   │   └── server.ts
│   │
│   └── web/src/
│       ├── features/
│       │   ├── storefront/
│       │   ├── menu/
│       │   ├── cart-checkout/
│       │   ├── order-tracking/
│       │   └── admin/
│       ├── shared/                    # Cliente HTTP, ThemeProvider (+ caché), Skeletons
│       └── App.tsx
```

---

## 4. Modelo de Datos (PostgreSQL + Drizzle ORM) — 9 tablas

### 4.1 Módulo `restaurante`

**`configuracion_restaurante`** (registro único del tenant)
| Columna | Tipo |
|---|---|
| id | SERIAL PRIMARY KEY |
| nombre_comercial | VARCHAR(120) NOT NULL |
| eslogan | VARCHAR(255) |
| telefono_whatsapp | VARCHAR(25) NOT NULL — formato internacional sin `+` (ej. `573001234567`) |
| direccion_texto | VARCHAR(255) NOT NULL |
| url_google_maps | TEXT |
| color_primario_hex | VARCHAR(7) NOT NULL DEFAULT `'#EA580C'` |
| color_acento_hex | VARCHAR(7) NOT NULL DEFAULT `'#1E293B'` |
| moneda_codigo | VARCHAR(5) NOT NULL DEFAULT `'COP'` — código ISO 4217 |
| **zona_horaria** *(V1.1)* | VARCHAR(50) NOT NULL DEFAULT `'America/Bogota'` — identificador IANA |
| **formato_regional** *(V1.5)* | VARCHAR(35) NOT NULL DEFAULT `'es-CO'` — etiqueta BCP 47 (`es-CO`, `en-US`, `es-MX`); define separadores y posición del símbolo en los precios |
| actualizado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |

**`horarios`**
| Columna | Tipo |
|---|---|
| id | SERIAL PRIMARY KEY |
| dia_semana | SMALLINT NOT NULL UNIQUE (0 = domingo … 6 = sábado) |
| hora_apertura | VARCHAR(5) NOT NULL (`HH:mm`) |
| hora_cierre | VARCHAR(5) NOT NULL (`HH:mm`) |
| cerrado | BOOLEAN NOT NULL DEFAULT FALSE |

**Reglas de horario (V1.1):**
- Toda comparación de hora se hace en la `zona_horaria` configurada, nunca en la hora del servidor.
- Si `hora_cierre <= hora_apertura`, el turno **cruza la medianoche** (ej. 18:00–02:00 del sábado termina el domingo a las 02:00).
- `abiertoAhora` debe considerar el turno de **hoy** y el turno nocturno del **día anterior** que aún no ha terminado.
- Formato validado con Zod: `^([01]\d|2[0-3]):[0-5]\d$`.
- Limitación V1 documentada: un solo turno por día (sin jornada partida almuerzo/cena).

### 4.2 Módulo `seguridad`

**`usuarios_admin`**
| Columna | Tipo |
|---|---|
| id | UUID PRIMARY KEY DEFAULT gen_random_uuid() |
| email | VARCHAR(150) NOT NULL — único sin distinguir mayúsculas (índice único sobre `lower(email)`) |
| password_hash | TEXT NOT NULL |
| rol | VARCHAR(20) NOT NULL DEFAULT `'ADMIN'` (`ADMIN` \| `OPERADOR`) |
| activo *(V1.6)* | BOOLEAN NOT NULL DEFAULT TRUE — `false`: no puede iniciar sesión y sus pases dejan de valer |
| version_sesion *(V1.6)* | INTEGER NOT NULL DEFAULT 0 — "edición" vigente de sus pases; subirla invalida todos los anteriores |
| creado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |

**Matriz de permisos (V1.1):**
| Acción | ADMIN (dueño) | OPERADOR (empleado) |
|---|:---:|:---:|
| Listar pedidos / cambiar estado (#9, #10) | ✅ | ✅ |
| Alternar disponibilidad de plato (#6) | ✅ | ✅ |
| Crear/editar platos (#5) | ✅ | ❌ |
| Gestionar categorías (#4) | ✅ | ❌ |
| Actualizar perfil, horarios, colores, WhatsApp (#2) | ✅ | ❌ |
| Gestionar usuarios del panel (#12, V1.6) | ✅ | ❌ |
| Cambiar su propia contraseña (#13, V1.7) | ✅ | ✅ |

### 4.3 Módulo `catalogo`

**`categorias`**: `id SERIAL PK`, `nombre VARCHAR(80) NOT NULL`, `orden_visual INTEGER NOT NULL DEFAULT 0`, `activa BOOLEAN NOT NULL DEFAULT TRUE`.

**`platos`**: `id UUID PK`, `categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT` *(FK interna del módulo: permitida)*, `nombre VARCHAR(120) NOT NULL`, `descripcion TEXT`, `precio_actual NUMERIC(10,2) NOT NULL CHECK (precio_actual > 0)`, `imagen_url TEXT`, `disponible BOOLEAN NOT NULL DEFAULT TRUE`, `creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()`.

**`etiquetas`**: `id SERIAL PK`, `nombre VARCHAR(50) NOT NULL`, `slug VARCHAR(50) NOT NULL UNIQUE`.
> **Decisión V1.1:** las etiquetas se gestionan **solo mediante el seed**. No existe slice administrativo para crearlas en V1. El panel solo permite asociar etiquetas existentes a platos (slice #5).

**`plato_etiquetas`**: `plato_id UUID REFERENCES platos(id) ON DELETE CASCADE`, `etiqueta_id INTEGER REFERENCES etiquetas(id) ON DELETE CASCADE`, `PRIMARY KEY (plato_id, etiqueta_id)`.

### 4.4 Módulo `pedidos`

**`pedidos`**
| Columna | Tipo |
|---|---|
| id | UUID PRIMARY KEY DEFAULT gen_random_uuid() |
| codigo_corto | VARCHAR(15) NOT NULL UNIQUE — ver formato abajo |
| cliente_id | UUID NULL — gancho V2, siempre NULL en V1 |
| nombre_cliente_temporal | VARCHAR(100) NOT NULL |
| telefono_contacto | VARCHAR(25) NOT NULL |
| tipo_entrega | VARCHAR(20) NOT NULL (`RECOGER` \| `DOMICILIO`) |
| direccion_entrega | TEXT NULL — obligatoria si `DOMICILIO` |
| notas_generales | TEXT NULL |
| total_calculado | NUMERIC(10,2) NOT NULL |
| estado | VARCHAR(20) NOT NULL DEFAULT `'PENDIENTE_PAGO'` |
| creado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |
| actualizado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |

**`detalle_pedidos`**
| Columna | Tipo |
|---|---|
| id | UUID PRIMARY KEY DEFAULT gen_random_uuid() |
| pedido_id | UUID NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE *(FK interna: permitida)* |
| **plato_id** *(V1.1)* | UUID NOT NULL — **sin FK** (referencia lógica a `catalogo`) |
| nombre_plato_historico | VARCHAR(120) NOT NULL |
| precio_unitario_historico | NUMERIC(10,2) NOT NULL |
| cantidad | INTEGER NOT NULL CHECK (cantidad > 0) |
| notas_plato | VARCHAR(255) NULL |

**Formato de `codigo_corto` (V1.1):** `PED-XXXXX`, 5 caracteres aleatorios criptográficamente seguros (`crypto.randomInt`) del alfabeto sin ambigüedades `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (31 símbolos → ~28,6 millones de combinaciones). Si hay colisión con el índice `UNIQUE`, se reintenta (máx. 5 intentos). Se almacena en mayúsculas; la búsqueda normaliza la entrada.

**Máquina de estados (V1.1):**
```text
PENDIENTE_PAGO ──► EN_PROCESO ──► PAGADO ──► ENTREGADO
      │   │             │
      │   └─────────────┼──────────► PAGADO
      └─────────────────┴──────────► CANCELADO
```
| Desde | Hacia permitido |
|---|---|
| PENDIENTE_PAGO | EN_PROCESO, PAGADO, CANCELADO |
| EN_PROCESO | PAGADO, CANCELADO |
| PAGADO | ENTREGADO |
| ENTREGADO | — (final) |
| CANCELADO | — (final) |

---

## 5. Backlog V1: 13 Vertical Slices

Cada slice es autocontenido, con validación Zod, errores tipados, prueba unitaria si contiene lógica de negocio y **prueba de integración del endpoint**.

| # | Módulo | Slice | Acceso | Responsabilidad y reglas |
|---|---|---|---|---|
| 1 | restaurante | obtener-perfil-restaurante | Público `GET /api/v1/restaurante` | Configuración, horarios y `abiertoAhora` calculado en la zona horaria del restaurante (incluye turnos que cruzan medianoche). |
| 2 | restaurante | actualizar-perfil-restaurante | ADMIN `PUT /api/v1/admin/restaurante` | Actualiza datos del local, WhatsApp, colores (validados `^#[0-9A-Fa-f]{6}$`), zona horaria (IANA válida) y horarios. |
| 3 | catalogo | listar-menu-publico | Público `GET /api/v1/catalogo` | Categorías activas por `orden_visual` con sus platos (incluido `disponible` para la insignia "Agotado") y etiquetas. Filtro opcional `?etiqueta=slug`. |
| 4 | catalogo | gestionar-categorias | ADMIN `POST/PUT /api/v1/admin/categorias` | Crear, renombrar, reordenar, activar/desactivar. |
| 5 | catalogo | crear-o-editar-plato | ADMIN `POST/PUT /api/v1/admin/platos` | Crea/actualiza plato, valida `precio_actual > 0`, sincroniza etiquetas existentes. |
| 6 | catalogo | alternar-disponibilidad-plato | ADMIN, OPERADOR `PATCH /api/v1/admin/platos/:id/disponibilidad` | Marca disponible/agotado. |
| 7 | pedidos | crear-pedido | Público `POST /api/v1/pedidos` | (a) Rechaza con `409 RESTAURANTE_CERRADO` si `restauranteContract.estaAbiertoAhora()` es falso. (b) Valida existencia y `disponible === true` vía `catalogoContract`. (c) Calcula el total en unidades mínimas. (d) Genera `codigo_corto`. (e) Guarda pedido + detalles en una transacción. (f) Devuelve `whatsappUrl` (`https://wa.me/{tel}?text={encodeURIComponent(mensaje)}`) con código, ítems, total y entrega. Con rate limit. |
| 8 | pedidos | consultar-estado-pedido | Público `GET /api/v1/pedidos/:codigoCorto` | Búsqueda insensible a mayúsculas. **Respuesta pública mínima:** código, estado, ítems (nombre, cantidad, subtotal), total, tipo de entrega y fecha. **Nunca** teléfono, dirección, notas ni nombre completo. Con rate limit. |
| 9 | pedidos | listar-pedidos-operacion | ADMIN, OPERADOR `GET /api/v1/admin/pedidos` | Pedidos recientes con filtro por estado y búsqueda por código o nombre (datos completos). *(V1.6)* `?estado=A,B&q=&limite=30&cursor=`: búsqueda sin importar tildes ni mayúsculas (`translate`, sin extensiones) y con `%`/`_` escapados; paginación por cursor `(creado_en, id)` con la hora como texto (microsegundos); respuesta `{ pedidos, siguienteCursor }`; cursor manipulado → `400 CURSOR_INVALIDO` (ADR-21). En la web, `/admin/pedidos`: pestañas por estado ("Por atender" por defecto), buscador con espera de 300 ms, "Cargar más", se actualiza sola cada 10 s y dibuja solo los botones de la máquina de estados compartida (cancelar pide confirmación). |
| 10 | pedidos | cambiar-estado-pedido | ADMIN, OPERADOR `PATCH /api/v1/admin/pedidos/:id/estado` | Aplica solo las transiciones de la máquina de estados (§4.4). Transición inválida → `409 TRANSICION_INVALIDA`. Cuerpo `{ desde, estado }` *(V1.6)*: si el pedido ya no está en `desde` → `409 PEDIDO_DESACTUALIZADO` (con `estadoActual`); repetir un cambio ya hecho → `200` sin modificar nada (ADR-20). |
| 11 | seguridad | iniciar-sesion-admin | Público `POST /api/v1/auth/login` | Verifica credenciales (bcrypt/argon2) y emite JWT o cookie HTTP-Only con el rol. Rate limit estricto contra fuerza bruta. Mensaje de error genérico (no revela si el email existe). Cuenta desactivada → `403 CUENTA_DESACTIVADA`, solo con la contraseña correcta *(V1.6)*. Complementos: `POST /api/v1/auth/logout` (cierra este dispositivo), `POST /api/v1/auth/logout/todos` (con sesión; cierra todos, ADR-18) y `GET /api/v1/auth/sesion`. |
| 12 | seguridad | gestionar-usuarios *(V1.6)* | ADMIN `GET/POST /api/v1/admin/usuarios`, `PATCH /api/v1/admin/usuarios/:id`, `PUT /api/v1/admin/usuarios/:id/contrasena` | Lista (sin hashes), crea (email único sin distinguir mayúsculas → `409 EMAIL_EN_USO`; contraseña ≥ 12 caracteres, sin reglas de composición), cambia rol y activa/desactiva, y restablece contraseñas. Desactivar y restablecer suben `version_sesion`. Nadie se modifica a sí mismo (`409 NO_PUEDES_MODIFICARTE`). No se borran usuarios: se desactivan (ADR-19). |
| 13 | seguridad | cambiar-contrasena-propia *(V1.7)* | ADMIN, OPERADOR `PUT /api/v1/auth/contrasena` | Cada persona cambia SU contraseña: `{ actual, nueva }` (`.strict()`; la nueva sigue la política de #12 y debe ser distinta). Actual incorrecta → `400 CONTRASENA_ACTUAL_INCORRECTA` (no 401: la sesión sí vale). Sube `version_sesion` (cierra los OTROS dispositivos) y entrega a este un pase nuevo con el MISMO vencimiento. Límite: el cupo del login, por usuario. El `UPDATE` exige el hash verificado; dos cambios simultáneos → el segundo `409 CONTRASENA_CAMBIADA`. En la web, `/admin/mi-contrasena` (enlace en el encabezado del panel), con `autocomplete` para el gestor de contraseñas. |

### 5.1 Política de rate limiting (V1.1)
| Ruta | Límite inicial (por IP) |
|---|---|
| `POST /api/v1/auth/login` | 5 intentos / 15 min |
| `POST /api/v1/pedidos` | 5 / min |
| `GET /api/v1/pedidos/:codigoCorto` | 30 / min |
| Resto de rutas públicas | 100 / min |
| Rutas del panel *(V1.6)* | 100 / min **por usuario** (ver abajo) |

Los valores son configurables por variables de entorno.

**Clave del límite *(V1.6, ADR-22)*:** si la petición trae un pase con **firma válida**, el cupo es del usuario; si no (sin pase o con firma falsa), de la IP. `POST /api/v1/auth/login` cuenta **siempre** por IP.

---

## 6. Despliegue Económico ($0 USD/mes) y UX

- **Frontend:** sitio estático en Vercel, que además reenvía `/api/*` a la API (ADR-15 y ADR-23). Configuración en `apps/web/vercel.json`.
- **Backend:** Render (plan gratuito, Docker), descrito en `render.yaml` (Blueprint). El plan gratuito no tiene *pre-deploy command*: el contenedor aplica las migraciones al arrancar y solo si salen bien inicia el servidor (`exec`, para recibir SIGTERM). Solo despliega con el CI en verde (`autoDeployTrigger: checksPass`).
- **Base de datos:** Neon, región AWS us-east-1 (misma zona que Render `virginia`).
- **Imágenes:** URLs externas o Cloudinary (plan gratuito).
- **Cold start:** el backend gratuito de Render se duerme tras 15 min sin visitas y tarda ~1 min en despertar (Vercel espera hasta 120 s) (Neon también suspende la base de datos). El frontend debe mostrar skeleton loaders y mensajes amables; nunca una pantalla en blanco.
- **Caché de tema (V1.1):** el `ThemeProvider` guarda en `localStorage` la última configuración recibida (colores, nombre) y la aplica de inmediato en la siguiente visita, mientras llega la respuesta de la API. Así se evita el parpadeo de colores por defecto.

---

## 7. Protocolo de Trabajo y Hoja de Ruta

No se avanza de fase sin confirmación explícita del arquitecto.

- **Fase 0 — Cimientos:** workspaces pnpm, `docker-compose.yml`, Drizzle, migraciones de las 9 tablas, `seed.ts` (4 categorías, ~12 platos, 5 etiquetas, horarios, 1 ADMIN y 1 OPERADOR), configuración de Vitest y **pipeline de CI en GitHub Actions**.
- **Fase 1 — Núcleo público de lectura:** slices #1 y #3, interfaz pública (tema dinámico con caché, horarios, ubicación, filtros). Tests unitarios del cálculo de horario (zona horaria y medianoche) y de integración de ambos endpoints.
- **Fase 2 — Pedidos y WhatsApp:** carrito en `localStorage`, slices #7 y #8, enlace de WhatsApp, rate limiting. Tests unitarios (totales, código corto, mensaje de WhatsApp) y de integración (pedido válido, plato agotado, restaurante cerrado, consulta sin datos sensibles).
- **Fase 3 — Seguridad y panel:** slices #11, #2, #4, #5, #6, #9 y #10, autorización por rol y vistas protegidas. Tests de la máquina de estados y de permisos (OPERADOR recibe 403 en rutas exclusivas de ADMIN).
- **Fase 4 — Pulido:** estados de carga, responsive móvil, auditoría de cero datos quemados y README técnico (diagramas, decisiones, guía de despliegue, insignia de CI).

### Reglas por entrega
- Un alcance acotado por turno, con la ruta exacta de cada archivo creado o modificado.
- Al finalizar: cómo se respetaron los límites entre módulos y qué comandos ejecutar para verificar.
- Nunca agregar tablas, rutas ni componentes de cuentas de clientes (V2).

---

## 8. Registro de Decisiones de Arquitectura (ADR)

| ADR | Decisión | Motivo | Consecuencia aceptada |
|---|---|---|---|
| 01 | Zona horaria IANA en la configuración | Los servidores en la nube corren en UTC; `abiertoAhora` sería incorrecto. | Dependencia de una utilidad de fechas que soporte zonas horarias. |
| 02 | Código corto aleatorio alfanumérico de 5 caracteres | Un código secuencial permite enumerar pedidos ajenos (vulnerabilidad IDOR). En V1 no hay cuentas: **poseer el código es el permiso**, así que debe ser no adivinable. | Códigos menos "bonitos" que `PED-1042`; reintentos ante colisión. |
| 03 | Sin FK entre módulos (`detalle_pedidos.plato_id`) | Una FK acopla dos módulos en la base de datos e impide borrar platos que alguna vez se pidieron. El congelamiento histórico ya preserva la información. | La integridad entre módulos la garantiza la aplicación (validación vía contrato al crear el pedido), no la base de datos. |
| 04 | Dinero en unidades mínimas enteras | Evita errores de punto flotante (`0.1 + 0.2 ≠ 0.3`); la plantilla puede usarse con monedas con decimales. | Conversión explícita en la frontera de persistencia. |
| 05 | Pedidos bloqueados con el local cerrado (en servidor) | Una regla de negocio no puede depender solo de la UI. | `pedidos` depende del contrato público de `restaurante`. |
| 06 | Estado `ENTREGADO` posterior a `PAGADO` | Pagado no implica entregado. | Un estado y una transición adicionales. |
| 07 | Etiquetas solo por seed en V1 | Reduce alcance; se espera que cambien rara vez. | Para crear etiquetas hay que modificar el seed o la base de datos. |
| 08 | pnpm workspaces | Instalación más rápida y manejo estricto de dependencias (sin dependencias fantasma). | Requiere tener pnpm instalado (vía `corepack`). |
| 09 | `TIMESTAMPTZ` en todas las fechas | Guarda el instante exacto (UTC) y evita ambigüedades entre el reloj del servidor y el del restaurante; complementa ADR-01. | Ninguna relevante: es la práctica recomendada por PostgreSQL. |
| 10 | Restricciones `CHECK` en la base de datos además de Zod | Defensa en profundidad: la base de datos rechaza datos inválidos aunque lleguen por otra vía (seed, consola SQL, un bug). Los valores de los enums se generan desde `@restaurante/shared`. | Las reglas se expresan en dos lugares (Zod y SQL); los enums comparten fuente. |
| 11 | TypeScript 6 en lugar de 7 | TypeScript 7 (reescrito en Go) aún no expone la API de JavaScript que necesita `typescript-eslint` (exige `typescript < 6.1`). | Se pierde la velocidad del compilador nativo; migrar cuando el ecosistema lo soporte. |
| 12 | Fronteras entre módulos verificadas por ESLint | La regla "cada módulo es dueño de sus tablas" se convierte en una verificación automática (`no-restricted-imports`) que falla en CI, en lugar de depender de la disciplina. | Hay que mantener la lista de módulos en `eslint.config.mjs` al agregar uno nuevo. |
| 13 | JSON de la API en camelCase | Es la convención de JavaScript: la web usa los campos sin traducir nombres. SQL conserva snake_case y Drizzle traduce entre ambos (`casing`). | Los nombres difieren entre la base de datos y la API (`abierto_ahora` no existe como columna; `color_primario_hex` ↔ `colorPrimarioHex`). |
| 14 | Formato regional del restaurante, no del visitante | Moneda y formato son del negocio: un restaurante de Bogotá cobra "$ 32.000" y así debe verlo todo visitante, aunque su navegador esté en inglés. Usar el idioma del navegador mostraría "$32,000" o "32.000 $" para el mismo precio. | Un campo más en la configuración; un visitante extranjero ve el formato local (es el comportamiento esperado al pagar en ese país). |
| 15 | Sesión del panel en cookie HttpOnly + web y API en el mismo sitio (proxy `/api`) | JavaScript no puede leer una cookie HttpOnly: un script inyectado no puede robar la sesión. Servir la API detrás de la misma dirección de la web (proxy de Vite, nginx o la plataforma de hosting) hace la cookie "propia": Safari no la bloquea y `SameSite=Strict` frena CSRF. | El hosting de la web debe reenviar `/api/*` a la API. Cerrar sesión borra la cookie de ese dispositivo; para invalidar copias robadas ver ADR-18. |
| 16 | La sesión vence en el próximo corte (12 a. m. o 12 p. m.) en la hora del restaurante | Decisión del Arquitecto: los pases se renuevan en horarios fijos y predecibles, como un cambio de turno. Si el corte está a menos de 2 h, se salta al siguiente (nadie recibe un pase que vence en minutos). | Una sesión dura entre 2 y 14 horas; en turnos nocturnos que cruzan la medianoche puede pedirse un nuevo inicio de sesión a las 12 a. m. |
| 17 | `TRUST_PROXY` = **direcciones** de nuestros proxies (`uniquelocal`, IP o CIDR), nunca `true` ni un número | Auditoría del Día 8: con `true` se confiaba en toda la cadena `X-Forwarded-For`, y escribiendo una IP inventada en cada intento se saltaban los límites de solicitudes, incluido el de inicio de sesión. Fastify 5 ignora (cierra) la confianza por número de saltos. Con las direcciones del proxy, la IP del visitante es la que agregó nuestro proxy, que nadie puede falsificar. | Cada despliegue debe conocer la red de su proxy (Docker: `uniquelocal`; detrás de Vercel ver ADR-23). La API valida el valor al arrancar y se niega a iniciar con `true` o un número. |
| 18 | Revocación de sesiones: el guardia revisa en la base de datos que la cuenta siga **activa** y que el pase sea de la **versión** vigente (`version_sesion`); el rol también se toma de ahí | Auditoría del Día 8: una copia de la cookie seguía sirviendo tras cerrar sesión, y un empleado despedido conservaba su pase hasta el corte. Se usa un **contador** y no una fecha de "cerrado desde": la hora de emisión del JWT (`iat`) tiene precisión de segundos y dependería del reloj; el contador no. Separación de conceptos (decisión del Arquitecto, opción B): `activo` lo cambia solo un ADMIN, la versión la sube el propio usuario ("Cerrar sesión en todos los dispositivos"), y "Cerrar sesión" afecta solo al dispositivo (computador compartido del restaurante). | Una consulta (por clave primaria) a la base de datos en cada petición del panel: el JWT ya no es puramente autocontenido. Los pases emitidos antes de V1.6 (sin versión) dejan de valer: hay que volver a iniciar sesión una vez. Un modo mantenimiento y un "super administrador" quedan para V2. |
| 19 | Gestión de usuarios (#12): nadie se modifica a sí mismo; desactivar y restablecer la contraseña invalidan los pases; los cambios bloquean las filas (`FOR UPDATE`, en orden de id) y vuelven a verificar a quien actúa | Si desactivar solo cambiara `activo`, al reactivar a alguien revivirían sus pases viejos (incluida una copia robada). Prohibir la auto-modificación garantiza que siempre quede un ADMIN activo. Sin el bloqueo, dos ADMIN que se quitan el rol al mismo tiempo pasarían ambos la verificación y quedarían cero administradores (condición de carrera, probada de forma determinista). Contraseñas: longitud mínima de 12 y sin reglas de composición (NIST SP 800-63B, OWASP ASVS). | Para cambiar la propia contraseña está el slice #13, que pide la actual (V1.7). El ADMIN conoce la contraseña inicial del empleado y se la entrega en persona. Sin borrado: la lista conserva a los desactivados. |
| 20 | Cambio de estado del pedido con **concurrencia optimista**: la web envía `desde` y la API ejecuta `UPDATE … WHERE id = :id AND estado = :desde` | "Actualización perdida": la cocina ve un pedido pendiente y lo cancela, pero la caja ya lo pasó a en proceso; EN_PROCESO → CANCELADO es legal y se cancelaría un pedido en preparación por una decisión tomada con información vieja. Comparar y cambiar en UNA sentencia no deja hueco entre leer y escribir (PostgreSQL re-evalúa el `WHERE` tras esperar un bloqueo; probado con dos peticiones simultáneas). Para una sola fila basta esto; el `FOR UPDATE` de ADR-19 se reserva para invariantes de varias filas. La máquina de estados vive en `@restaurante/shared`: la API la aplica y la web solo dibuja los botones válidos. | El cliente debe enviar el estado que veía; un 409 obliga a la web a recargar y mostrar el estado real. Repetir un cambio ya hecho es idempotente (200), no un error. |
| 21 | Lista de pedidos con **paginación por cursor** `(creado_en, id)` y **logs sin la query** de la URL | Con `OFFSET`, un pedido nuevo corre la lista y se ve uno repetido o se salta otro. El `id` desempata pedidos con la misma hora (`now()` es igual en toda una transacción). La hora viaja como texto de PostgreSQL: un `Date` de JavaScript pierde los microsegundos y se saltaría pedidos. Fastify registraba la URL completa: `?q=Ana María` dejaba nombres de clientes en logs que se guardan por meses (Ley 1581); ahora se registra solo la ruta, para TODAS las rutas. | Sin "ir a la página 7": solo "cargar más". Índice `pedidos_creado_id_idx (creado_en, id)` **ascendente** a propósito: PostgreSQL lo recorre al revés y eso da `DESC NULLS FIRST`, el orden de `ORDER BY … DESC`; uno declarado `DESC` (drizzle lo genera `NULLS LAST`) el planificador lo ignora (medido con 100k pedidos: "Todos" y "Cargar más" pasan de ~16 ms a ~0,1 ms; una prueba lo vigila). La búsqueda por nombre en "Todos" sí recorre la tabla (`translate` no usa índice; ~170 ms con 100k pedidos, ~2 años de un restaurante); dentro de "Por atender" usa el índice de estado (<1 ms). `pg_trgm` queda como mejora si crece. Los logs no muestran qué se buscó. |
| 22 | Límite de solicitudes **por usuario** cuando hay un pase con firma válida; por IP en los demás casos; el login siempre por IP | Recorrido real del slice #12: tres navegadores en la misma IP recibieron `429` en lecturas normales. En un restaurante, la caja, la cocina y los meseros salen por el mismo router (una IP): con la vista de pedidos refrescándose sola, se bloquearían entre ellos. La clave se toma de la **firma** (sin consultar la base de datos): si bastara con leer el `sub` del pase sin verificarlo, cada petición podría inventarse un usuario y estrenar un cupo. El login queda por IP para que tener sesión no dé intentos extra de contraseña. | Un pase revocado pero bien firmado sigue contando para su usuario hasta vencer (el guardia lo rechaza igual con 401). Los contadores viven en memoria de cada instancia: con varias instancias haría falta un almacén compartido (Redis). |
| 23 | Producción: la web en **Vercel reenvía `/api/*`** a la API en Render (`vercel.json`, regla `routes` con `${API_ORIGEN}`); Vercel agrega un **encabezado secreto** `x-proxy-secreto` y solo con él la API cree en `x-vercel-forwarded-for`; quien llama directo se identifica por `cf-connecting-ip` | Mantiene ADR-15 en producción: el navegador habla solo con el dominio de la web, así la cookie sigue `SameSite=Strict` y no hace falta CORS (es lo mismo que el proxy de Vite y el nginx de Docker). Problema: Vercel se conecta a Render desde IPs que cambian y no se pueden listar en `TRUST_PROXY` (ADR-17); todos los visitantes compartirían un cupo de solicitudes. Solución documentada por Vercel ("restringir el origen al tráfico de Vercel"): un secreto compartido que solo Vercel conoce. Si coincide (comparación de tiempo constante), la API reemplaza `X-Forwarded-For` por la IP de `x-vercel-forwarded-for`, que Vercel escribe y el visitante no puede falsificar (Vercel sobrescribe el que trae); sin pulsera usa `PLATAFORMA_ENCABEZADO_IP` (en Render, `cf-connecting-ip`: Render está detrás de Cloudflare, que lo escribe y rechaza con 403 a quien lo trae inventado); el secreto se borra antes de llegar a las rutas y a los logs. Se hace en `rewriteUrl` de Fastify porque es lo primero que corre: en `onRequest` el log de "petición entrante" ya habría salido con la IP de Vercel. Se eligió `vercel.json` y no `vercel.ts`: `@vercel/config` 0.16 tenía tipos que contradicen la documentación. | Dos variables `PROXY_SECRETO` iguales (Vercel y Render, ≥32 caracteres, distinto de `SESION_SECRETO`); sin secreto la API ignora `x-vercel-forwarded-for`. `PLATAFORMA_ENCABEZADO_IP` viene vacío por defecto (en local o Docker cualquiera podría inventarlo). El build de Vercel falla si faltan `API_ORIGEN` (https, sin ruta) o `PROXY_SECRETO`, o si `VITE_API_URL` tiene valor (`despliegue/verificar-variables.mjs`). Caché de Vercel apagado para `/api/*` (`x-vercel-enable-rewrite-caching: 0`): la API decide su caché. Encontrado con un registro de diagnóstico temporal en Render, con el camino real visitante → [Vercel] → Cloudflare → balanceador → proxy local `127.0.0.1` → API: (1) con `TRUST_PROXY=uniquelocal` todos los visitantes eran `127.0.0.1` (un solo cupo para el mundo); (2) leyendo `X-Forwarded-For` quedaba la IP de Cloudflare, distinta en cada petición (límites inútiles); (3) Vercel no reenvía `x-real-ip` a un destino externo. `TRUST_PROXY` en Render = `loopback,uniquelocal`. La API toma `PORT` de la plataforma si no hay `API_PORT`. Un atacante que llame directo a Render sin el secreto sigue limitado por su IP real. |

---

## 9. Cronograma (2 semanas, ajustado a V1.1)

Cada día de **Construcción** incluye las pruebas del código que se crea; los días de **Pruebas y Auditoría** amplían la cobertura, prueban casos límite y revisan la arquitectura.

### Semana 1 — Cimientos, catálogo público y flujo de pedidos
| Día | Enfoque | Entregables |
|---|---|---|
| 1 (lun) | Construcción | Monorepo pnpm (`apps/api`, `apps/web`, `packages/shared`), `docker-compose.yml` con PostgreSQL, 9 tablas en Drizzle, `seed.ts` (ADMIN + OPERADOR), Vitest configurado y **pipeline de CI**. |
| 2 (mar) | Pruebas y Auditoría | Levantar el entorno desde cero, migraciones y `pnpm db:seed`. Revisar índices y FK **(solo FK internas de cada módulo; ninguna entre módulos)**. Tipos compartidos compilando en modo estricto. CI en verde. |
| 3 (mié) | Construcción | Slices #1 y #3 (+ contrato `restauranteContract`), theming con variables CSS **y caché en localStorage**, vista pública (encabezado, horarios, ubicación, menú filtrable). |
| 4 (jue) | Pruebas y Auditoría | `abiertoAhora` con zona horaria y turnos que cruzan medianoche. Auditoría de datos quemados, vista móvil y skeleton loaders. Tests de integración de #1 y #3. |
| 5 (vie) | Construcción | Carrito en localStorage, contrato `catalogoContract`, slices #7 y #8, generador `PED-XXXXX` alfanumérico, bloqueo con local cerrado, **rate limiting** y redirección a `wa.me`. |
| 6 (sáb) | Pruebas y Auditoría | Vitest: totales en unidades mínimas, congelamiento histórico y código corto. Intentar manipular precios desde el navegador; verificar que la consulta pública no expone datos sensibles. Flujo completo hasta WhatsApp. |
| dom | Descanso | — |

### Semana 2 — Panel administrativo, máquina de estados y despliegue
| Día | Enfoque | Entregables |
|---|---|---|
| 7 (lun) | Construcción | Slice #11, middleware de autenticación **y autorización por rol**, slices #2, #4, #5 y #6. |
| 8 (mar) | Pruebas y Auditoría | Ninguna ruta `/api/v1/admin/*` responde sin sesión; **OPERADOR recibe 403 en rutas exclusivas de ADMIN**; rate limit del login; marcar un plato como agotado; cambios de color/teléfono reflejados en la tienda. |
| 9 (mié) | Construcción | Slices #9 y #10 y vista operativa (filtros por estado, búsqueda por código o nombre). |
| 10 (jue) | Pruebas y Auditoría | Todas las transiciones de la máquina de estados (**`ENTREGADO` y `CANCELADO` finales**), simulación de una jornada completa y revisión del aislamiento entre módulos. |
| 11 (vie) | Construcción | Despliegue (Neon/Supabase, Render/Koyeb, Cloudflare Pages/Vercel), variables de entorno y README con diagramas, ADR, insignia de CI y guía de instalación. |
| 12 (sáb) | Pruebas y Auditoría | Prueba desde el celular (incluido un cold start), limpieza del repositorio y cierre de la V1 (tag `v1.0.0`). |
| dom | Descanso | Cierre del proyecto. |
