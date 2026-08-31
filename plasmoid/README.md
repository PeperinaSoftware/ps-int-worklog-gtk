# Jira / Clockify Worklog Calendar — KDE Plasma 6 Plasmoid

Plasmoide nativo para **KDE Plasma 6** que muestra **una vista semanal** (Domingo a Sábado)
con los **worklogs** del usuario, permitiendo trabajar con tres fuentes
intercambiables:

- **Jira** (default): worklogs vía la REST API v3.
- **Clockify**: time entries vía la API v1 con `X-Api-Key`.
- **Jira / Clockify** (combinado): cada día se parte en dos columnas
  verticales — Jira a la izquierda (lila) y Clockify a la derecha
  (verde claro / color del proyecto en modo Clockify puro). Útil para
  ver dónde te falta cargar y para mirror Jira → Clockify con un click.

Permite **arrastrar sobre el grid** para crear una entrada y abre el modal
correspondiente (Jira: issue picker + comment; Clockify: project + tags +
billable + description). Las credenciales de Jira se comparten con el
plasmoide *Categorized ToDo* (mismo `categorizedtodorc`).

---

## 📌 Migración a KDE Plasma 6 (Notas para usuarios de Plasma 5)

El widget original fue diseñado para **KDE Plasma 5** (utilizando `QtQuick 2.15`, `PlasmaCore 2.0`, `PlasmaComponents 2.0`, `metadata.desktop` y `kpackagetool5`).

Esta versión ha sido **completamente portada y modernizada para KDE Plasma 6 y Qt 6**:
- **Framework Kirigami y Qt 6**: Sustitución de `PlasmaCore` por `org.kde.kirigami` (`Kirigami.Units`, `Kirigami.Theme`, `Kirigami.Icon`).
- **Raíz PlasmoidItem**: Adaptado al nuevo ciclo de vida de componentes de Plasma 6 (`PlasmoidItem` en `main.qml`, con soporte de `activationTogglesExpanded` y preload).
- **Compatibilidad con Wayland**: Manejo refinado del foco y renderizado de la ventana emergente en sesiones modernas de Wayland.
- **Metadatos KPlugin**: Migración a `metadata.json` con `X-Plasma-API-Minimum-Version: "6.0"`.
- **Herramienta de paquete**: Gestión e instalación oficial mediante `kpackagetool6`.

---

## Modos

Cambiá entre fuentes desde el menú **hamburguesa** del footer (a la
izquierda de **Configurar…**):

| Modo | Qué muestra |
|---|---|
| **Jira** | Solo worklogs de Jira en la columna del día (full width). |
| **Jira / Clockify** | Día partido al medio: Jira (lila) a la izquierda, Clockify (verde claro) a la derecha. Aparece un botón extra **"Jira → Clockify"** en el footer para copiar worklogs de Jira como entradas Clockify con `description = CP-XXX: título`. |
| **Clockify** | Solo entradas Clockify, full width, coloreadas con el color del proyecto (si el proyecto tiene uno en Clockify). |

El **botón pin** en la esquina superior derecha del header mantiene el
popup abierto hasta que se vuelva a tocar (toggle de
`plasmoid.hideOnWindowDeactivate`).

---

## Vista compacta

Un solo ícono de calendario en el panel. Clic abre el popup.

---

## Configuración

### Pestaña *General*

| Campo | Default | Notas |
|---|---|---|
| Modo de vista | `9h` | `9h` = 09:00–18:00 ; `24h` = 00:00–24:00 |
| Auto-sincronización | `60s` | Intervalo automático: desactivado, 30s, 60s (1m), 2m, 5m, 10m, 15m. Configurable también desde la flecha del botón de sync en el header. |
| Filtro de tareas en modal | `Mis abiertas` | Presets limpios: *Mis tareas abiertas*, *Mis tareas (todas incl. cerradas)*, *Todas las abiertas del equipo*, *Recientes de todos* o *Personalizado*. |
| Ancho/alto popup | 1100 × 650 | en píxeles |
| Objetivo diario (h) | 8 | usado para el diff de la fila de totales |
| JQL del picker | `assignee = currentUser() AND statusCategory != Done` | para el modal de crear worklog de Jira |
| Máx. issues picker | 50 | |
| Mostrar título Jira | off | si está on, los bloques Jira muestran `CP-XXXX: título`; off muestra solo `CP-XXXX` |
| Logs | on | activa `console.log` para los stores Jira y Clockify |

### Pestaña *Jira*

Site URL + email + API token + botón de prueba. **Compartido** con el
plasmoide *Categorized ToDo* via `~/.config/categorizedtodorc`.

### Pestaña *Clockify*

| Campo | Notas |
|---|---|
| API key | Generala en Clockify → Perfil → Settings → API. Botón **Probar** dispara `GET /user` para validar. |
| Workspace ID | Opcional. Vacío = se autoresuelve a tu workspace por defecto en la primera sync. |
| Proyecto por defecto (ID) | Usado por el modal cuando creás una entrada nueva, y por el sync Jira → Clockify. Vacío = sin proyecto. |
| Billable por defecto | Marca como facturable las nuevas entradas. |
| Color de bloques | Color personalizable para los bloques de Clockify (usado en modo combinado y en proyectos sin color propio en Clockify). |

---

## Endpoints usados

### Jira

| Acción | Endpoint |
|--------|----------|
| Usuario actual | `GET /rest/api/3/myself` |
| Worklogs de la semana | `POST /rest/api/3/search/jql` con `worklogAuthor = currentUser() AND worklogDate >= …` + `fields=summary,worklog` |
| Crear / editar / borrar | `POST/PUT/DELETE /rest/api/3/issue/<key>/worklog[/<id>]` |

### Clockify

Auth: header `X-Api-Key`. Base: `https://api.clockify.me/api/v1`.

| Acción | Endpoint |
|--------|----------|
| Usuario actual + workspace | `GET /user` |
| Proyectos (con colores) | `GET /workspaces/{wid}/projects?archived=false` |
| Tags | `GET /workspaces/{wid}/tags?archived=false` |
| Time entries de la semana | `GET /workspaces/{wid}/user/{uid}/time-entries?start=…&end=…` |
| Crear | `POST /workspaces/{wid}/time-entries` |
| Editar | `PUT /workspaces/{wid}/time-entries/{id}` |
| Borrar | `DELETE /workspaces/{wid}/time-entries/{id}` |

Los **colores por proyecto** se leen desde el campo `color` de cada
proyecto y se usan como tinte del bloque en modo Clockify puro. En modo
combinado todos los bloques Clockify son verde claro para distinguirlos
visualmente de Jira.

---

## Sync Jira → Clockify

En modo combinado aparece un botón **"Jira → Clockify"** en el footer.
Lógica:

1. Para cada worklog de Jira en la semana visible, mira si ya existe una
   entrada Clockify con la misma `description` y un `start` ±1 min.
2. Si no existe, crea una nueva con:
   - `start`/`end` = los del worklog Jira
   - `description` = `<issueKey>: <issueSummary>` (ej. `CP-1234: Tarea`)
   - `billable` = el default configurado
   - `projectId` = el default configurado (si lo hay)
3. Muestra `created / skipped / failed` en la barra de estado.

Después del sync se refresca automáticamente la semana.

---

## Imputación interactiva 1 a 1: Clockify → Jira

Para imputar de forma segura sin riesgo de duplicar ni sobreescribir horas masivamente en clientes externos:
- **Detección inteligente de tickets**: Al pasar el mouse por un bloque de Clockify o abrir su edición, aparece el botón directo **"Imputar en Jira…"** (`→`).
- **Extracción automática**: El sistema detecta códigos de ticket (ej. `PS-201`, `COMARB-45`, `TOY-12`) en la descripción o proyecto de Clockify y pre-selecciona la instancia de Jira adecuada.
- **Soporte de tickets cerrados / resueltos**: Si el caso ya fue cerrado en Jira, el sistema lo valida en tiempo real y lo deja imputar de todos modos. Además, en el modal de carga se incluye el botón **"Cerradas"** para listar casos finalizados o escribir directamente el código del ticket en el buscador y presionar Enter para traerlo.
- **Confirmación antes de enviar**: Abre el modal de carga de Jira con el ticket detectado, horario y descripción listos para verificar, ajustar o cambiar de Jira antes de confirmar el registro.

---

## Multi-Jira (Jira 1 y Jira 2)

Desde **Configurar → Jira** se puede habilitar una **segunda instancia de
Jira** con credenciales propias (independientes, no compartidas con el
plasmoide ToDo) y asignarle un **nombre o etiqueta personalizada** a cada una
(ej. `COMARB` y `Peperina`):

- **Nombres y colores independientes**: Si no se configuran nombres, por defecto se identifican como `Jira 1` y `Jira 2`. Al personalizarlos, se actualizan dinámicamente en modales, botones, sync y totales. Cada instancia tiene su color configurable (se dibujan translúcidos en el calendario).
- **Modal de carga con Recientes**: Con 2 Jiras aparecen pestañas con los nombres configurados. Además, se incluye una fila de **chips de tickets recientes** (los últimos imputados en la semana) para seleccionarlos rápidamente con un clic.
- **Selector de Jira en panel inferior**: Podés alternar qué Jira gobierna el panel inferior (Anillos de Sprint/Horas, Tabla de Subtareas/Tickets y Heatmap mensual) mediante los botones directos a la derecha del panel. Si la segunda instancia no maneja Sprints (ej. Service Desk), se muestra limpiamente el estado sin romper.
- **Sincronización Jira → Clockify**: El botón **Jira → Clockify** utiliza el **mapeo por instancia** configurado en **Configurar → Clockify** (Jira 1 → Proyecto A, Jira 2 → Proyecto B).

---

## Resumen semanal y alertas de horas diarias

- **Resumen al pasar el mouse (Footer Tooltip)**: Al posar el cursor sobre el total de horas en el pie del widget, se despliega un tooltip con el **desglose completo de horas por ticket/proyecto**, ordenado de mayor a menor y discriminado por cada instancia de Jira y Clockify.
- **Alertas visuales de Daily Goal**: En los días laborales (Lunes a Viernes hasta hoy), la celda de totales diarios resalta en verde si se cumplió el objetivo (ej. 8h), en ámbar si faltan horas `(-Xh)`, o en rojo suave `0h (-8h)` si no se ha registrado ninguna hora ese día.

---

## Google Calendar (solo lectura)

Botón de **tilde arriba a la derecha** del popup: prende/apaga la vista de
los eventos de Google Calendar como **bloques rojos translúcidos detrás**
del worklog. Son **inamovibles** y **no seleccionables**; quedan por
detrás, así que podés cargar horas "encima". En modo **Jira/Clockify** el
bloque ocupa el **ancho completo** de la columna (las dos mitades como uno
solo).

Auth por OAuth de dispositivo (sin servidor local): se autoriza una sola
vez con un código corto y se guarda un refresh token. Paso a paso de cómo
crear el cliente OAuth en Google Cloud (plan gratuito) y elegir el
calendario en **[docs/GOOGLE_CALENDAR.md](docs/GOOGLE_CALENDAR.md)**.

---

## Drag-to-create

- En modos puros (Jira o Clockify): drag vertical → modal de la fuente
  correspondiente.
- En modo combinado: la **mitad izquierda** del día abre el modal de
  Jira, la **mitad derecha** abre el modal de Clockify. El rectángulo
  semi-transparente del drag se ajusta al ancho de la mitad presionada.

Cada paso del drag snapea a slots de 30 min.

---

## Instalación

```bash
cd worklog-plasmoid
./install.sh             # instala / upgradea (usa kpackagetool6)
./install.sh --dev       # symlink para desarrollo
./install.sh --uninstall # remover
```

Después: clic derecho en el panel → **Añadir widgets…** → buscar
**Jira / Clockify Worklog Calendar**. Si no aparece, un logout/login
alcanza (no hace falta reiniciar plasmashell a mano).

---

## Limitaciones conocidas

- Solo se trabajan worklogs/entries propios del usuario autenticado.
- Comentarios Jira se envían/reciben como ADF *plain text* (1 párrafo).
- Tags de Clockify: multi-select, pero no se pueden crear desde el
  plasmoide (usá la UI de Clockify para eso).
- Drag dentro de un único día. Span multi-día → crear dos entradas.
- Sync de la semana es **manual** (botón ↻).
- En modo Clockify puro, los bloques se colorean con el color del
  proyecto solo si el proyecto tiene uno seteado en Clockify; si no, se
  usa un verde claro por defecto.

---

## Debugging

Toggle de logs en cada pestaña (Jira / Clockify). El botón **ⓘ** del
popup muestra el log combinado de los dos stores incluso si los toggles
de consola están off.

Para mirar por journalctl:

```bash
journalctl --user -f _COMM=plasmashell | grep -E '\[JiraWorklog\]|\[Clockify\]'
```

---

## Licencia

MIT.
