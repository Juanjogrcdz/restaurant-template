# Especificación — App de gestión interna (App v1: salón y reservas)

> Complementa a [`ESPECIFICACION.md`](ESPECIFICACION.md), que sigue siendo la fuente de verdad del sistema. Todo lo que allí se exige (módulos aislados, sin FK entre módulos, `TIMESTAMPTZ`, `CHECK` además de Zod, JSON en camelCase, pruebas de integración por slice, concurrencia explícita) **aplica igual aquí**. Este documento solo agrega lo nuevo: el módulo `mesas`, los slices #14–#20 y los ADR 24–29.
>
> **Estado:** fases 2, 3 y 4 construidas (tablas `mesas`, `uniones`, `reservas` y `reserva_mesas`; slices #14–#19). Pendiente de la fase 4: medir el SSE a través de Vercel ya desplegado (§7). Sigue la fase 5: panel web.

## 1. Propósito y alcance

Una **app Android (APK)** para el personal del restaurante, instalada en un equipo fijo del local, que muestra y gestiona **en tiempo real** el estado del salón: qué mesas están libres, ocupadas o reservadas, qué mesas se juntaron y qué reservas hay en el día.

- Es **gestión interna**: el cliente que quiera reservar llama o escribe al restaurante, y un empleado registra la reserva. No hay reservas en línea.
- Es una **app de verdad**: la interfaz va dentro del APK (no es un navegador que abre la web) y la sesión usa un token guardado en el almacén seguro de Android (ADR-26).
- Habla con **la misma API** que la tienda y el panel. No hay un segundo backend: la app es otro "salón" conectado a la misma cocina.
- **Solo con conexión a internet** (ADR-27).

### 1.1 Alcance por versión

| | Incluye |
|---|---|
| **App v1** (este documento) | Mesas con apodo y capacidad · estados Libre / Ocupada / Reservada · uniones de mesas · reservas del día · tiempo real · sesión móvil · APK |
| **App v2** (NO implementar todavía) | Pedidos en mesa creados por el personal · asistencia de empleados con ID de registro · inventario ligero con recetas opcionales (stock negativo permitido, solo alertas) |

### 1.2 Decisiones del Arquitecto (registradas)

| Tema | Decisión |
|---|---|
| Tecnología del cliente | **Capacitor**: el mismo código React del panel, empaquetado como APK |
| Tiempo real | **SSE** (Server-Sent Events) |
| Sesión en el APK | **Token en el almacén seguro de Android**, no cookie |
| Roles | Solo **ADMIN** y **OPERADOR**; no se crea un rol MESERO (la app vive en un equipo fijo) |
| Mesas | Solo estado; la capacidad informa cuántas personas caben. No se cuentan las personas sentadas |
| Reservas | Nombre, teléfono (opcional), fecha y hora, número de personas, notas (opcional) y mesas asignadas |
| Conexión | Siempre con internet; sin modo sin conexión |

---

## 2. Módulo `mesas`

Un módulo nuevo, dueño exclusivo de sus 4 tablas. No consulta tablas de otros módulos y ninguno consulta las suyas (ESLint lo verifica, ADR-12).

### 2.1 Conceptos

- **Mesa:** un lugar físico con un **apodo** que pone el restaurante ("M2", "Terraza 1", "Barra") y una **capacidad** (personas que caben).
- **Unión:** dos o más mesas juntadas que funcionan como una sola. Su capacidad es la **suma**: M2 (4) + M4 (2) = **M2-M4 (6)**. Su nombre se arma con los apodos en el orden del salón.
- **Unidad de servicio:** lo que tiene estado y se atiende. Es **una mesa suelta** o **una unión**. Mientras una mesa está unida, no tiene estado propio: el estado es el de su unión (ADR-28).
- **Reserva:** un compromiso con un cliente para una fecha y hora, con las mesas que se le apartaron.

### 2.2 Modelo de datos

**`mesas`**
| Columna | Tipo |
|---|---|
| id | SERIAL PRIMARY KEY |
| apodo | VARCHAR(30) NOT NULL — único sin distinguir mayúsculas (índice único sobre `lower(apodo)`) |
| capacidad | SMALLINT NOT NULL `CHECK (capacidad BETWEEN 1 AND 30)` |
| estado | VARCHAR(20) NOT NULL DEFAULT `'LIBRE'` (`LIBRE` \| `OCUPADA` \| `RESERVADA`) — solo tiene sentido si la mesa está suelta |
| union_id | INTEGER NULL REFERENCES uniones(id) ON DELETE RESTRICT *(FK interna: permitida)* |
| orden_visual | INTEGER NOT NULL DEFAULT 0 — orden en el tablero |
| activa | BOOLEAN NOT NULL DEFAULT TRUE — una mesa retirada no se borra: se desactiva (como los usuarios, ADR-19) |
| creado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |

`CHECK (union_id IS NULL OR estado = 'LIBRE')`: una mesa unida guarda `LIBRE` como valor neutro, porque su estado real es el de la unión. Así, al separarla, ya queda libre. Y `CHECK (activa OR union_id IS NULL)`: una mesa retirada no puede seguir unida.

**`uniones`**
| Columna | Tipo |
|---|---|
| id | SERIAL PRIMARY KEY |
| estado | VARCHAR(20) NOT NULL DEFAULT `'LIBRE'` (`LIBRE` \| `OCUPADA` \| `RESERVADA`) |
| creado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |

La capacidad y el nombre de la unión **no se guardan**: se calculan de sus mesas, así nunca se desincronizan.

**`reservas`**
| Columna | Tipo |
|---|---|
| id | UUID PRIMARY KEY DEFAULT gen_random_uuid() |
| nombre_cliente | VARCHAR(100) NOT NULL |
| telefono_contacto | VARCHAR(25) NULL |
| fecha_hora | TIMESTAMPTZ NOT NULL — se muestra y se agrupa por día en la `zona_horaria` del restaurante (ADR-01) |
| personas | SMALLINT NOT NULL `CHECK (personas BETWEEN 1 AND 200)` |
| notas | VARCHAR(255) NULL — "cumpleaños", "silla para bebé"… |
| estado | VARCHAR(20) NOT NULL DEFAULT `'PENDIENTE'` (`PENDIENTE` \| `LLEGO` \| `NO_LLEGO` \| `CANCELADA`) |
| creado_por | UUID NOT NULL — **sin FK** (referencia lógica a `seguridad.usuarios_admin`, ADR-03) |
| creado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |
| actualizado_en | TIMESTAMPTZ NOT NULL DEFAULT NOW() |

**`reserva_mesas`**: `reserva_id UUID REFERENCES reservas(id) ON DELETE CASCADE`, `mesa_id INTEGER REFERENCES mesas(id) ON DELETE RESTRICT`, `PRIMARY KEY (reserva_id, mesa_id)`.

Índices: `reservas(fecha_hora)` (agenda del día y cruces) y `reserva_mesas(mesa_id)` ("¿qué reservas usan la M4?"). `CHECK` de `reservas`: nombre no vacío, personas entre 1 y 200, estado válido.

> **¿Por qué la reserva apunta a mesas y no a una unión?** Las uniones son temporales: se arman cuando llega el grupo y se deshacen cuando se va. Una reserva para el sábado no puede depender de una unión que hoy no existe. La reserva guarda **qué mesas** se apartaron, y al marcar **Llegó** el sistema las une si son varias (§2.4).

### 2.3 Máquina de estados de una unidad de servicio (mesa suelta o unión)

```text
LIBRE ──► RESERVADA ──► OCUPADA ──► LIBRE
  │           │                       ▲
  │           └──► LIBRE (no llegó)   │
  └──────────────► OCUPADA ───────────┘
```

| Desde | Hacia permitido |
|---|---|
| LIBRE | OCUPADA, RESERVADA |
| RESERVADA | OCUPADA, LIBRE |
| OCUPADA | LIBRE |

- La máquina vive en `@restaurante/shared` (como la de pedidos, ADR-20): la API la aplica y la interfaz solo dibuja los botones válidos.
- **Concurrencia optimista** (ADR-20): el cliente envía `{ desde, estado }` y la API ejecuta `UPDATE … WHERE id = :id AND estado = :desde`. Si otro dispositivo la cambió primero → `409 MESA_DESACTUALIZADA`, con el estado actual. Repetir un cambio ya hecho → `200` sin modificar nada.
- **Los estados se cambian a mano** (ADR-29): el sistema no pone una mesa en Reservada por sí solo cuando se acerca la hora.

### 2.4 Reglas de uniones

1. **Unir** exige **2 o más** mesas, todas **activas**, **sueltas** y **LIBRES**. La unión nace **LIBRE**. Las mesas se juntan antes de sentar al grupo.
2. Una mesa pertenece **como máximo a una** unión a la vez.
3. **Separar** exige que la unión esté **LIBRE**. En una transacción, sus mesas quedan sueltas y LIBRES y luego la unión se borra (la FK `ON DELETE RESTRICT` obliga a soltarlas primero).
4. Unir y separar tocan **varias filas**: se bloquean con `FOR UPDATE` **en orden de id**, como en ADR-19. Sin eso, dos dispositivos que unen M2-M4 y M4-M5 al mismo tiempo dejarían la M4 en dos uniones. Probado con dos peticiones simultáneas.
   **Orden global de bloqueo del módulo:** primero la **reserva** (si la hay), luego las **mesas** (por id) y al final las **uniones** (por id). Unir, separar, Apartar y Llegó siguen ese orden; si dos operaciones bloquearan en órdenes distintos, podrían esperarse para siempre (*deadlock*).
5. No se puede desactivar una mesa unida ni una mesa ocupada o reservada.

### 2.5 Reglas de reservas

| Desde | Hacia permitido |
|---|---|
| PENDIENTE | LLEGO, NO_LLEGO, CANCELADA |
| LLEGO · NO_LLEGO · CANCELADA | — (finales) |

- **Crear:** nombre, personas, fecha y hora (no en el pasado, con un margen de 15 min → si no, `422 RESERVA_EN_EL_PASADO`) y **al menos una mesa activa** (si no, `404 MESA_NO_ENCONTRADA`). El teléfono y las notas son opcionales. Quien la anota queda en `creado_por`.
- **Fecha y hora "de pared".** El cliente envía `{ fecha: "2026-12-31", hora: "19:30" }`, como lo dice quien llama, y **el servidor** las convierte en un instante con la `zona_horaria` del restaurante (leída por `restauranteContract`, nunca de su tabla). Así no importa si la tableta tiene mal configurada su zona. Las respuestas traen `fecha` y `hora` locales y `fechaHora` en ISO 8601.
- **Editar:** solo mientras está `PENDIENTE` (cambiar hora, personas o mesas). Si ya se cerró → `409 RESERVA_CERRADA` con `estadoActual`. Corregir datos de una reserva cuya hora ya pasó se permite; moverla a otra hora en el pasado, no.
- **Avisos, no bloqueos.** La API responde con `advertencias` y el personal decide:
  - `CAPACIDAD_INSUFICIENTE`: las personas superan la suma de capacidades (a veces se agrega una silla);
  - `CRUCE_DE_RESERVAS`: otra reserva `PENDIENTE` usa alguna de esas mesas en una ventana de **±2 horas**.
- **Apartar mesas** (botón de la agenda): pasa las mesas asignadas a **RESERVADA**. Si son varias y están sueltas y libres, primero las une. Es manual (ADR-29). Responde la unidad resultante; apartar dos veces no crea otra unión.
- **Llegó:** la reserva pasa a `LLEGO`, y sus mesas (o su unión) pasan a **OCUPADA**. Si eran varias y no estaban unidas, se unen en la misma transacción. Si alguna está ocupada por otro cliente → `409 MESAS_NO_DISPONIBLES`, sin cambiar nada. Tocar "Llegó" dos veces responde `200` sin volver a tocar las mesas.
- **Cómo se llevan las mesas a RESERVADA u OCUPADA** (función pura `planearMesas`): una mesa suelta → se cambia; todas en **la misma** unión → se cambia la unión; varias sueltas → se unen. Una mesa ya `RESERVADA` se acepta (se asume que es para esta reserva). Es `409 MESAS_NO_DISPONIBLES`, con un mensaje que nombra las mesas, si alguna está ocupada, retirada, o si están **repartidas** (unas unidas con otras mesas): eso lo resuelve una persona separando o cambiando las mesas de la reserva.
- **No llegó / Cancelada:** si sus mesas (o su unión) están **RESERVADAS**, vuelven a **LIBRE**. La unión se conserva; separarla es otra acción. El estado de la mesa no dice para qué reserva se apartó: si dos reservas cruzadas comparten mesa, el aviso `CRUCE_DE_RESERVAS` ya lo advirtió al crearlas.
- **Datos personales (Ley 1581):** nombre y teléfono solo los ve el personal con sesión. El teléfono es opcional. Las rutas de reservas no registran la query de la URL en los logs (ADR-21). La depuración de reservas antiguas queda pendiente para una versión posterior.

### 2.6 Permisos

| Acción | ADMIN | OPERADOR |
|---|:---:|:---:|
| Crear, editar, ordenar y desactivar mesas (#14) | ✅ | ❌ |
| Ver el salón y recibir sus cambios en vivo (#15, #19) | ✅ | ✅ |
| Cambiar el estado de una mesa o unión (#16) | ✅ | ✅ |
| Unir y separar mesas (#17) | ✅ | ✅ |
| Crear, editar y cambiar el estado de reservas (#18) | ✅ | ✅ |
| Iniciar sesión en la app (#20) | ✅ | ✅ |

---

## 3. Slices nuevos (#14–#20)

Las rutas usan el límite por usuario del panel (ADR-22). Toda escritura avisa al canal en vivo **después** de confirmar la transacción.

| # | Módulo | Slice | Acceso | Responsabilidad y reglas |
|---|---|---|---|---|
| 14 | mesas | gestionar-mesas | ADMIN `GET/POST /api/v1/admin/mesas`, `PUT /api/v1/admin/mesas/:id` | Crear (apodo único sin distinguir mayúsculas → `409 APODO_EN_USO`), editar apodo y capacidad, reordenar (`PUT /api/v1/admin/mesas/orden`, con todas las mesas), desactivar o reactivar. Retirar una mesa unida, ocupada o reservada → `409 MESA_EN_USO` (§2.4, regla 5). |
| 15 | mesas | ver-salon | ADMIN, OPERADOR `GET /api/v1/admin/salon` | "Foto" del salón: unidades de servicio (mesas sueltas y uniones con nombre, capacidad y estado) en `orden_visual`, y las reservas `PENDIENTE` de hoy. Es lo que la app vuelve a pedir cuando llega un aviso en vivo. |
| 16 | mesas | cambiar-estado-unidad | ADMIN, OPERADOR `PATCH /api/v1/admin/mesas/:id/estado`, `PATCH /api/v1/admin/uniones/:id/estado` | `{ desde, estado }` con la máquina de §2.3. Una mesa unida → `409 MESA_UNIDA` (se cambia su unión). |
| 17 | mesas | unir-y-separar | ADMIN, OPERADOR `POST /api/v1/admin/uniones`, `DELETE /api/v1/admin/uniones/:id` | `{ mesaIds }` con las reglas de §2.4. Errores: `409 MESA_NO_DISPONIBLE` (alguna no está suelta y libre), `404 MESA_NO_ENCONTRADA` (no existe o está retirada) y, al separar, `409 UNION_EN_USO` (la unión está ocupada o reservada). |
| 18 | mesas | gestionar-reservas | ADMIN, OPERADOR `GET /api/v1/admin/reservas?dia=AAAA-MM-DD`, `POST`, `PUT /:id`, `PATCH /:id/estado`, `POST /:id/apartar` | Agenda por día (de medianoche a medianoche en la zona del restaurante; sin `dia`, hoy), alta y edición (`{ reserva, advertencias }`), Llegó / No llegó / Cancelada y "Apartar mesas" (§2.5). Errores: `404 RESERVA_NO_ENCONTRADA`, `404 MESA_NO_ENCONTRADA`, `409 RESERVA_CERRADA`, `409 MESAS_NO_DISPONIBLES`, `422 RESERVA_EN_EL_PASADO`. Cada reserva trae `esProxima` (ADR-29). |
| 19 | mesas | salon-en-vivo | ADMIN, OPERADOR `GET /api/v1/admin/salon/eventos` | Canal **SSE** (ADR-24). Al conectar envía `retry: 3000` y la versión actual; luego `event: salon` / `data: {"version":N}` con cada cambio, y un latido (`: latido`) cada 25 s. **Toda escritura exitosa** (2xx) de `/admin/mesas`, `/admin/uniones` y `/admin/reservas` avisa, en el gancho `onResponse` (después de confirmar la transacción); se decide por prefijo, así una ruta nueva avisa sola. El servidor cierra el canal al vencer la sesión o a los 10 min, y el cliente se reconecta pasando otra vez por el guardia. Máximo 5 canales por usuario → `429 DEMASIADAS_CONEXIONES`. Responde con `Cache-Control: no-store`, `X-Accel-Buffering: no` y `Connection: close` (al terminar, la conexión no queda en espera; si quedara, el apagado del servidor se quedaría esperándola). Al apagar el servidor se cierran todos los canales. |
| 20 | seguridad | iniciar-sesion-movil | Público `POST /api/v1/auth/login-movil` | Igual que #11 (mismas validaciones, mismo límite de 5 intentos por IP, misma cuenta desactivada → `403`), pero responde `{ token, venceEn }` en el cuerpo en vez de una cookie (ADR-26). |

---

## 4. ADR nuevos

| ADR | Decisión | Motivo | Consecuencia aceptada |
|---|---|---|---|
| 24 | **Tiempo real con SSE**, y el aviso dice solo "el salón cambió" (con un número de versión); el dispositivo vuelve a pedir la foto completa (#15) | SSE es HTTP normal, va en un solo sentido (servidor → dispositivo) y los navegadores se reconectan solos. WebSockets sobra: los cambios ya viajan por la API normal. Avisar "vuelve a mirar" en vez de enviar "qué cambió" evita los errores clásicos de aplicar cambios en desorden o perder uno durante una reconexión: al reconectar, el dispositivo pide la foto y queda al día. El latido cada 25 s evita que proxies y balanceadores corten la conexión por inactividad. | El canal vive **en la memoria de la instancia** (un `EventEmitter`): con un solo servidor funciona; con varios, cada uno solo avisaría a sus conectados y habría que usar `LISTEN/NOTIFY` de PostgreSQL (mismo límite que ADR-22). Una conexión abierta por dispositivo; en Render gratis, una conexión abierta mantiene despierto el servicio y gasta horas del plan. **Por verificar en la fase 4:** si el reenvío de Vercel sostiene conexiones largas; si no, el panel web sigue con *polling* cada 10 s (ya probado) y el SSE queda para la app, que habla directo con la API. El `EventSource` del navegador no permite enviar el encabezado `Authorization`: la app leerá el canal con `fetch` en modo *stream*. |
| 25 | Módulo **`mesas`** con uniones como **entidad propia** y reservas que apuntan a **mesas**, no a uniones | Ver §2.2. Guardar la capacidad de la unión duplicaría un dato que ya se puede calcular. | Un `CHECK` raro (`union_id IS NULL OR estado = 'LIBRE'`) para que la mesa unida no tenga un estado que contradiga al de su unión. |
| 26 | **Sesión móvil con token Bearer** guardado en el **almacén seguro de Android** (Keystore); la web sigue con cookie (ADR-15) | Dentro del APK la interfaz vive en otro origen (`https://localhost`): la cookie `SameSite=Strict` del mismo sitio no aplica. El token es **el mismo JWT** (`sub`, `ver`, `exp`), con un campo `aud: "movil"`, y el guardia lo valida **igual que la cookie**: firma, cuenta activa y `version_sesion` en la base de datos (ADR-18). Por eso desactivar a un empleado o "Cerrar sesión en todos los dispositivos" también saca a la app al instante. Un token que se envía a mano en un encabezado no viaja solo como una cookie, así que no hay CSRF. | El guardia acepta dos entradas (cookie **o** `Authorization: Bearer`) y hay que probar ambas. CORS debe permitir **exactamente** el origen de la app (`CORS_ORIGINS`, sin credenciales). El vencimiento sigue el corte de las 12 (ADR-16): la app pide iniciar sesión dos veces al día. "Cerrar sesión" en la app borra el token del almacén. La app llama directo a Render (sin Vercel): la IP sale de `cf-connecting-ip` (ADR-23) y el cupo es por usuario (ADR-22). La URL de la API se fija al compilar el APK. |
| 27 | **Solo con conexión** | Trabajar sin internet exige guardar cambios en el dispositivo y resolver conflictos al reconectar (dos personas cambiaron la misma mesa sin verse). Es de los problemas más difíciles del desarrollo móvil, y el restaurante tiene wifi. | Sin internet, la app muestra un aviso claro y no permite cambios. |
| 28 | Mientras una mesa está unida, **el estado es de la unión**; unir y separar bloquean filas en orden de id | Si cada mesa de una unión guardara su propio estado, tarde o temprano una diría "ocupada" y la otra "libre". Una sola fuente evita la contradicción. El bloqueo en orden evita *deadlocks* y que una mesa termine en dos uniones (ADR-19). | Para cambiar el estado de una mesa unida hay que hacerlo sobre su unión (`409 MESA_UNIDA`). |
| 29 | **Los estados se cambian a mano**; nada cambia solo con la hora | Cambiar estados automáticamente exige un proceso que corra en segundo plano; en Render gratis el servicio duerme y no correría. Además, el personal sabe mejor que el reloj si el grupo de las 8 ya llegó. | La agenda **resalta** las reservas próximas (los próximos 60 min) para que el personal toque "Apartar mesas". |

---

## 5. La app (Capacitor)

- **Mismo código, dos destinos.** Las pantallas nuevas (tablero del salón y agenda de reservas) se construyen en `apps/web` como parte del panel. Capacitor empaqueta ese mismo código en un APK. En un computador basta el panel web; en una tableta o celular Android, el APK.
- **Estructura propuesta:** `apps/movil` con la configuración de Capacitor y el proyecto Android. Usa el *build* de `apps/web` en un modo `movil`, que entra directo al panel (sin la tienda), usa el token en vez de la cookie y llama a la API por su URL completa.
- **Compilar el APK** requiere Android Studio (SDK de Android y Java) en el computador del Arquitecto. El APK firmado se instala directamente en los equipos del restaurante (sin tienda de aplicaciones). Las reglas de Google para instalar apps fuera de la tienda (verificación de desarrolladores, 2026–2027) se revisan al llegar a esa fase.
- **El tablero:** una cuadrícula con un color por estado. Libre en verde, Ocupada en rojo y Reservada en ámbar, **siempre con texto además del color** (accesibilidad). Tocar una unidad muestra solo los botones válidos de la máquina de estados.

---

## 6. Plan de fases (App v1)

No se avanza de fase sin confirmación del Arquitecto. Cada fase con pruebas el mismo día y sabotajes.

| Fase | Entrega | Pruebas clave |
|---|---|---|
| 1 | Esta especificación | Revisión del Arquitecto |
| 2 | API: tablas y migración, seed de ejemplo (8 mesas), #14, #15, #16, #17 | Máquina de estados; uniones con dos peticiones simultáneas; permisos (OPERADOR → 403 en #14) |
| 3 | API: reservas (#18) | Advertencias; "Llegó" une y ocupa en una transacción; `409 MESAS_NO_DISPONIBLES` |
| 4 | Tiempo real (#19) | Un cambio en un dispositivo llega al otro; reconexión; verificación del SSE a través de Vercel |
| 5 | Panel web: tablero del salón y agenda | Pruebas de interfaz; accesibilidad (contraste, texto además del color) |
| 6 | Sesión móvil (#20), Capacitor y APK en un teléfono real | Guardia con cookie y con token; revocación también en la app; CORS solo para el origen de la app |

Al cerrar la fase 6, versión **`v1.1.0`**: según SemVer, se agregan funciones sin romper nada de lo existente.

## 7. Verificación del SSE a través de Vercel (fase 4)

**Lo que dice la documentación de Vercel** ([changelog del 8 de mayo de 2025](https://vercel.com/changelog/cdn-origin-timeout-increased-to-two-minutes)): en una reescritura hacia un servidor externo, Vercel espera **hasta 120 s el primer byte**, y después la respuesta puede durar más de dos minutos *"as long as it continues sending data at least once every 120 seconds"*. Aplica a **todos los planes**. Por eso el canal envía la versión al conectar (primer byte inmediato) y un latido cada 25 s (muy por debajo de 120 s).

**Lo que la documentación NO dice:** si Vercel entrega los mensajes en cuanto llegan o los acumula (*buffering*). Eso se mide con la API ya desplegada, en la consola del navegador (F12) sobre el panel en Vercel, con sesión iniciada:

```js
// 1) Escucha el canal y muestra cada trozo con el segundo en que llegó
const t0 = Date.now();
const r = await fetch('/api/v1/admin/salon/eventos');
console.log('estado', r.status, r.headers.get('content-type'));
const lector = r.body.getReader();
const dec = new TextDecoder();
(async () => {
  for (;;) {
    const { value, done } = await lector.read();
    const s = ((Date.now() - t0) / 1000).toFixed(1);
    if (done) { console.log(`cerrado a los ${s} s`); break; }
    console.log(`${s} s`, JSON.stringify(dec.decode(value)));
  }
})();
```

```js
// 2) En OTRA pestaña: cambia una mesa (y vuelve a correrlo para dejarla como estaba)
const { unidades } = await (await fetch('/api/v1/admin/salon')).json();
const m = unidades.find((u) => u.tipo === 'MESA');
await fetch(`/api/v1/admin/mesas/${m.id}/estado`, {
  method: 'PATCH',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ desde: m.estado, estado: m.estado === 'LIBRE' ? 'OCUPADA' : 'LIBRE' }),
});
```

| Qué se mide | Resultado esperado | Resultado real |
|---|---|---|
| Primer mensaje | `retry` y la versión, en menos de 1 s | *pendiente* |
| Aviso de un cambio (paso 2) | Llega en ~1 s (sin *buffering*) | *pendiente* |
| Latidos | Cada ~25 s, también pasados los 120 s | *pendiente* |
| Cierre | A los 600 s (10 min), lo cierra el servidor | *pendiente* |

**Si Vercel acumula los mensajes:** el panel web sigue con *polling* cada 10 s (ya probado) y el SSE queda para la app, que llama directo a Render (ADR-26).

### Fuera de alcance de la App v1
Pedidos en mesa, asistencia, inventario (App v2) · reservas en línea por parte de clientes · cambios automáticos por hora · modo sin conexión · notificaciones push · publicación en Google Play.
