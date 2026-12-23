# Manual de usuario

Este manual explica cómo usar la web del restaurante. Tiene dos partes:

- **[Parte A — Clientes](#parte-a--clientes-hacer-un-pedido):** ver el menú, hacer un pedido y seguirlo.
- **[Parte B — Dueño del restaurante](#parte-b--dueño-del-restaurante-panel-de-administración):** el panel de administración, para atender pedidos, cambiar el menú, el horario y los colores, y gestionar el equipo.

> Los nombres de botones y mensajes aparecen **en negrita**, tal como se ven en pantalla. Los ejemplos usan el restaurante de demostración, *La Brasa Dorada*.

---

## Parte A — Clientes: hacer un pedido

### 1. Ver el menú

Al abrir la página del restaurante verás:

- **Arriba**, el nombre del restaurante y si está **Abierto ahora** o **Cerrado ahora**.
- **Horarios** de toda la semana. El día de hoy aparece marcado con **(hoy)**.
- **Ubicación y contacto**, con los botones **Cómo llegar**, que abre Google Maps, y **Escríbenos por WhatsApp**.
- **Nuestro menú**, ordenado por categorías: entradas, platos fuertes, bebidas…

**Filtrar por etiqueta.** Encima del menú hay botones como **Picante**, **Vegetariano** o **Sin gluten**. Toca uno para ver solo esos platos, y **Todos** para volver al menú completo.

**Platos agotados.** Un plato con la etiqueta **Agotado** se acabó por hoy: se puede ver, pero no se puede agregar al pedido.

> **¿La página tarda en cargar?** Si nadie la ha visitado en un rato, la primera carga puede tardar unos segundos y verás el mensaje **"Estamos preparando todo, esto puede tardar unos segundos…"**. No cierres la página: el menú aparece solo.

### 2. Armar el pedido

1. Toca **Agregar** en cada plato que quieras.
2. Abajo aparece la barra **Ver mi pedido**, con la cantidad de platos y el total. Tócala para abrir **Tu pedido**.
3. En **Tu pedido** puedes:
   - cambiar la cantidad con **−** y **+**;
   - escribir una **nota para la cocina** en cada plato, por ejemplo "sin cebolla";
   - **Quitar** un plato.
4. Toca **Continuar**.

Tu pedido **se guarda en tu celular**: si cierras la página y vuelves, sigue ahí.

> **Si el restaurante está cerrado**, verás: *"Estamos cerrados en este momento. Puedes armar tu pedido, pero solo podrás enviarlo en el horario de atención."*
>
> **Si un plato se agotó mientras armabas el pedido**, aparece como **No disponible**. Quítalo para poder continuar.

### 3. Enviar el pedido

En **Datos de entrega** completa:

| Campo | Qué escribir |
|---|---|
| **Tu nombre** | Cómo te llamas. |
| **Teléfono de contacto** | Un número donde el restaurante te pueda llamar o escribir. |
| **¿Cómo lo recibes?** | **A domicilio** o **Recoger en el local**. |
| **Dirección de entrega** | Solo a domicilio: calle, número, barrio, apartamento… |
| **Notas para el restaurante (opcional)** | Por ejemplo: "pago en efectivo, necesito cambio". |

Revisa el **Total** y toca **Confirmar pedido**.

Verás la pantalla **¡Pedido registrado!**, con tu **código de pedido** (por ejemplo `PED-7K3QX`). Falta un paso:

> **Importante:** toca **Enviar pedido por WhatsApp**. Se abre WhatsApp con el pedido ya escrito; solo tienes que enviarlo. Por ahí el restaurante te confirma el pago y la entrega.

**Guarda tu código:** con él puedes consultar el estado del pedido cuando quieras.

### 4. Seguir tu pedido

En la página principal, busca **¿Ya hiciste un pedido?**, escribe tu código tal como te llegó (por ejemplo `PED-7K3QX`) y toca **Consultar estado**.

| Estado | Qué significa |
|---|---|
| **Recibido** | El restaurante recibió tu pedido y te confirmará el pago y la entrega por WhatsApp. |
| **En preparación** | Están preparando tu pedido. |
| **Pagado** | Confirmaron tu pago. El pedido va en camino o está listo para recoger. |
| **Entregado** | ¡Listo! Buen provecho. |
| **Cancelado** | El pedido se canceló. Si tienes dudas, escríbele al restaurante por WhatsApp. |

### Preguntas frecuentes (clientes)

- **No me deja confirmar el pedido.** Puede que el restaurante esté cerrado, que un plato se haya agotado o que falte algún dato; el formulario marca en rojo lo que hay que corregir.
- **Perdí mi código.** Escríbele al restaurante por WhatsApp con tu nombre y teléfono.
- **¿Hay un máximo?** Sí: hasta 30 platos distintos por pedido, y hasta 50 unidades de cada uno.

---

## Parte B — Dueño del restaurante: panel de administración

### 1. Entrar al panel

1. Abre la dirección de tu página agregando **`/admin`** al final (por ejemplo `https://tu-restaurante.vercel.app/admin`).
2. Escribe tu **Email** y tu **Contraseña** y toca **Ingresar**.
3. El panel se abre en **Pedidos**.

Mensajes que puedes ver al entrar:

| Mensaje | Qué hacer |
|---|---|
| *Email o contraseña incorrectos.* | Revisa mayúsculas, espacios y el teclado. Por seguridad, el mensaje no dice cuál de los dos está mal. |
| *Hiciste demasiadas solicitudes seguidas. Intenta de nuevo en N segundos.* | Después de **5 intentos fallidos** se bloquea por **15 minutos** desde esa conexión. Espera el tiempo que indica. |
| *Tu cuenta está desactivada. Habla con el administrador del restaurante.* | Otro administrador desactivó la cuenta (ver [Equipo](#6-equipo)). |

**¿Cuánto dura la sesión?** Hasta el **próximo corte de las 12**: si entras en la mañana, hasta el mediodía; si entras en la tarde, hasta la medianoche, en la hora del restaurante. Arriba verás **"Tu sesión vence a las …"**. Al vencer, el panel te pide entrar de nuevo.

**Salir del panel**

- **Cerrar sesión:** sales **solo en este dispositivo**. Úsalo en el computador compartido del restaurante.
- **Cerrar sesión en todos los dispositivos:** sales en el computador, en tu celular y en cualquier otro lugar donde hayas entrado. Úsalo si perdiste el celular o crees que alguien conoce tu contraseña.

**Cambiar mi contraseña.** Arriba, en **Cambiar mi contraseña**, escribe la actual y la nueva, de **mínimo 12 caracteres**. Una frase es más fácil de recordar, por ejemplo *«pollo asado con papas»*. Al cambiarla se cierran tus sesiones en los otros dispositivos; en el que usas, sigues dentro.

### 2. Pedidos (el día a día)

Arriba hay cuatro pestañas:

| Pestaña | Qué muestra |
|---|---|
| **Por atender** | Pedidos *Pendiente de pago*, *En preparación* y *Pagado*. Es la que se mira todo el día. |
| **Entregados** | Pedidos terminados. |
| **Cancelados** | Pedidos cancelados. |
| **Todos** | Todos los pedidos. |

- La lista **se actualiza sola** cada pocos segundos, así que no hace falta recargar la página.
- Usa **Buscar por código o nombre** para encontrar un pedido.
- Al final de la lista, **Cargar más pedidos** trae los más antiguos.

**Cada tarjeta de pedido muestra:**
- el código, el estado y la hora;
- el nombre del cliente y su teléfono (en el celular, tocar el número lo llama);
- **Domicilio:** con la dirección, o **Recoge en el local**;
- los platos, con sus cantidades y la **Nota:** de cada uno;
- las notas generales del pedido y el total.

**Mover un pedido de estado.** Los botones de cada tarjeta muestran solo los pasos permitidos:

```
Pendiente de pago ──► En preparación ──► Pagado ──► Entregado
        │                    │
        └────────────────────┴──► Cancelado
```

| Estado actual | Botones disponibles |
|---|---|
| **Pendiente de pago** | **Empezar a preparar** · **Marcar pagado** · **Cancelar pedido** |
| **En preparación** | **Marcar pagado** · **Cancelar pedido** |
| **Pagado** | **Marcar entregado** |
| **Entregado** / **Cancelado** | Ninguno: el pedido ya terminó. |

- **Cancelar** pide confirmación: **Sí, cancelar** o **No, volver**.
- Un pedido **pagado ya no se puede cancelar** desde el panel, porque eso sería un reembolso y se maneja directamente con el cliente.
- Si otra persona del equipo cambió el mismo pedido un momento antes, verás un aviso y la tarjeta se actualiza con el estado real. Revisa antes de volver a intentarlo.
- El cliente ve el nuevo estado al consultar su código.

**Flujo recomendado:**
1. Llega un pedido nuevo (**Pendiente de pago**) y el cliente te escribe por WhatsApp.
2. Confirma por WhatsApp el pago y la entrega.
3. Toca **Empezar a preparar**.
4. Cuando el pago esté confirmado, toca **Marcar pagado**.
5. Al entregar, toca **Marcar entregado**.

### 3. Catálogo (el menú)

Los operadores ven esta sección, pero solo pueden marcar platos agotados o disponibles. Crear y editar es solo para administradores.

**Marcar un plato agotado.** Cada plato tiene un interruptor **Disponible**. Apágalo cuando el plato se acabe y enciéndelo cuando vuelva. La tienda lo muestra como **Agotado** de inmediato. Los empleados (operadores) también pueden hacerlo.

**Categorías**
- **Nueva categoría:** escribe el **Nombre de la categoría**.
- **Editar:** cambia el nombre o desmarca **Visible en el menú**. Una categoría **Oculta** no se ve en la tienda, ni sus platos, y no se puede pedir de ella. Sirve, por ejemplo, para un menú de temporada.
- Las flechas **subir** y **bajar** cambian el orden en que aparecen las categorías en la tienda.

**Platos**
- **+ Plato**, dentro de una categoría, crea un plato nuevo. **Editar** cambia uno existente.
- Campos:

| Campo | Cómo llenarlo |
|---|---|
| **Nombre** | Como aparecerá en el menú. |
| **Precio** | Sin separador de miles; decimales con punto. Ejemplos: `32000` o `9.50`. |
| **Categoría** | En qué sección del menú aparece. |
| **Enlace de la imagen (opcional)** | Un enlace que empiece por `https://`, por ejemplo de Cloudinary. Sin imagen, se muestra la inicial del plato con el color de tu marca. |
| **Descripción (opcional)** | Ingredientes o acompañamientos. |
| **Etiquetas** | Picante, Vegetariano, Sin gluten… Son las que usan los clientes para filtrar. |

> Cambiar un precio **no altera los pedidos ya hechos**: cada pedido guarda el precio que tenía en el momento de pedirlo.

### 4. Perfil del restaurante

Es lo que ven tus clientes en la tienda. Tiene cuatro secciones:

| Sección | Qué contiene |
|---|---|
| **Datos del local** | **Nombre comercial**, **Eslogan (opcional)**, **WhatsApp para pedidos**, **Dirección** y **Enlace de Google Maps (opcional)**. |
| **Colores de la marca** | **Color principal** (botones y encabezado) y **Color de acento**. El texto sobre esos colores se ajusta solo, blanco u oscuro, para que siempre se lea. |
| **Región** | **Moneda** (código de 3 letras: COP, USD, MXN…), **Formato regional** (cómo se escriben los precios: es-CO, es-MX, en-US…) y **Zona horaria** (con ella se calcula si el local está abierto). |
| **Horario de atención** | Para cada día: hora en que **Abre**, hora en que **Cierra**, o la casilla **Cerrado** para los días de descanso. |

Toca **Guardar cambios**. Verás *"Cambios guardados. La tienda ya los muestra."*

**Consejos**
- **WhatsApp para pedidos:** escríbelo con el indicativo del país, por ejemplo `+57 300 123 4567`. **A ese número llegan los pedidos**, así que revísalo bien.
- **Turnos que pasan de la medianoche:** si la hora de cierre es menor que la de apertura, el turno termina en la madrugada del día siguiente. Por ejemplo, viernes de `18:00` a `02:00`.
- **Abrir un día especial:** si hoy abres más temprano, cambia la hora de apertura de hoy. Recuerda dejarla como estaba al día siguiente.

### 5. Roles: qué puede hacer cada persona

| | Administrador | Operador |
|---|:---:|:---:|
| Ver y mover pedidos | ✅ | ✅ |
| Marcar platos agotados o disponibles | ✅ | ✅ |
| Crear y editar platos y categorías | ✅ | ❌ |
| Cambiar su propia contraseña | ✅ | ✅ |
| Perfil del restaurante (datos, colores, horario) | ✅ | ❌ |
| Equipo (agregar, desactivar, restablecer) | ✅ | ❌ |

Si un operador intenta abrir una sección que no le corresponde, ve: *"No tienes permiso para ver esta sección. Pídele al administrador del restaurante que lo haga."*

### 6. Equipo

**Agregar persona:** escribe el **Email**, elige el **Rol** (Operador o Administrador) y una **Contraseña inicial** de mínimo 12 caracteres. Entrégale la contraseña **en persona** y pídele que la cambie al entrar, en **Cambiar mi contraseña**.

En la lista del equipo, junto a cada persona:

| Acción | Qué hace |
|---|---|
| **Rol** | Cambia entre Administrador y Operador. |
| **Restablecer contraseña** | Para quien la olvidó: le pones una nueva y se cierran todas sus sesiones abiertas. |
| **Desactivar** | Para quien ya no trabaja en el restaurante: no podrá entrar, y sus sesiones abiertas se cierran **en ese mismo momento**. Pide confirmación (**Sí, desactivar**). |
| **Reactivar** | Le devuelve el acceso a una cuenta desactivada. |

- **Nadie puede modificarse a sí mismo:** para cambiar tu propio rol o desactivarte, pídeselo a otro administrador. Así el restaurante nunca se queda sin administrador.
- Las cuentas desactivadas no se borran: quedan en la lista con la marca **Desactivada**.

### 7. Buenas prácticas de seguridad

- **Una cuenta por persona.** No compartas tu usuario: así cada quien tiene su propia contraseña y puedes quitarle el acceso solo a quien se va.
- **Cuando alguien deja el restaurante,** desactívalo ese mismo día.
- **En el computador compartido,** usa **Cerrar sesión** al terminar el turno.
- **Si pierdes el celular,** entra desde otro dispositivo y usa **Cerrar sesión en todos los dispositivos**. Luego cambia tu contraseña.
- **Nunca envíes tu contraseña por WhatsApp** ni la anotes a la vista.

### 8. Problemas frecuentes (dueño)

| Problema | Solución |
|---|---|
| Olvidé mi contraseña | Pídele a otro administrador que use **Restablecer contraseña**. Si eres el único administrador, contacta a quien instaló la web. |
| El panel me sacó de repente | Venció la sesión (corte de las 12), alguien usó **Cerrar sesión en todos los dispositivos**, o te desactivaron. Vuelve a entrar. |
| La tienda dice "Cerrado ahora" y debería estar abierta | Revisa el **Horario de atención** y la **Zona horaria** en el Perfil. |
| Los pedidos no llegan a mi WhatsApp | Revisa el **WhatsApp para pedidos** en el Perfil, con el indicativo del país. |
| La primera visita del día tarda | Es normal en el plan gratuito del servidor: tras 15 minutos sin visitas se "duerme" y tarda unos segundos en despertar. |
