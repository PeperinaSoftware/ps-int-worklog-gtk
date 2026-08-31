# Worklog Calendar Suite (Jira & Clockify)

Suite multiplataforma de calendario semanal (Domingo a Sábado) para registrar, visualizar y sincronizar **worklogs de Jira** y **time entries de Clockify**, con soporte de **múltiples instancias de Jira**, **Google Calendar** en segundo plano, **anillos de progreso de Sprint y Horas**, **heatmap mensual** y **tabla de subtareas**.

Este repositorio ofrece tres implementaciones según tu preferencia y entorno de escritorio:

| Edición | Tecnologías | Entornos recomendados | Ubicación |
|---|---|---|---|
| **Desktop App (Multiplataforma)** *(Nuevo)* | Tauri 2, Rust, React, TypeScript, Tailwind | Linux (CachyOS, Arch, Ubuntu, Fedora), Windows, macOS | Subcarpeta `desktop/` |
| **KDE Plasma 6 Plasmoid** *(Actualizado)* | QML, Qt 6, Kirigami, PlasmaComponents 3 | KDE Plasma 6.x (Arch, CachyOS, Fedora KDE 40+, Neon, Kubuntu 24.10+) | Subcarpeta `plasmoid/` |
| **GTK 4 / libadwaita** | Vala, GTK 4, libadwaita, libsoup-3.0 | Ubuntu / GNOME, XFCE, Linux Mint | Raíz (`src/`, `meson.build`) |

> **Nota sobre versiones de KDE:** El plasmoide original fue creado para el entorno anterior (KDE Plasma 5 / Qt 5). Esta versión ubicada en `plasmoid/` fue **completamente modernizada y portada a KDE Plasma 6 (Qt 6 / Kirigami / PlasmoidItem)**, eliminando las APIs obsoletas de Plasma 5 e incorporando soporte nativo para Wayland y las nuevas funcionalidades Multi-Jira.

![arquitectura](docs/overview.svg)

---

## Características principales

- **Grilla interactiva semanal**: Slots de 30 minutos, vista de 9h (09:00–18:00) o 24h. Arrastrá para crear, redimensionar bordes o mover bloques de día y hora. Menú contextual con clic derecho (Duplicar / Editar / Eliminar).
- **Tres modos de fuente**:
  - **Jira** (lila): Worklogs vía Jira Cloud REST API v3.
  - **Clockify** (verde claro / color por proyecto): Time entries vía Clockify API v1.
  - **Jira / Clockify combinado**: Día dividido en dos mitades (Jira a la izquierda, Clockify a la derecha).
- **Multi-Jira (Jira 1 y Jira 2)**:
  - Soporte de 2 instancias simultáneas de Jira con credenciales independientes (ej. cliente COMARB + soporte Peperina).
  - Nombres/etiquetas personalizables (por defecto `Jira 1` y `Jira 2`) y colores diferenciados para cada una (incluyendo color personalizado para Clockify).
  - Modal de carga con pestañas de instancias, selector de orden y acceso directo a **tickets recientes** imputados en la semana.
  - Mapeo independiente de proyectos para sincronización Jira → Clockify (Jira 1 → Proyecto A, Jira 2 → Proyecto B).
  - Selector en panel inferior para alternar qué Jira gobierna los anillos de Sprint y Horas, subtareas/tickets y heatmap.
- **Control de horas y productividad**:
  - **Tooltip de desglose semanal**: Al pasar el cursor sobre los totales en el pie, muestra el desglose exacto de horas por ticket/proyecto.
  - **Alertas de Daily Goal**: Resaltado visual en días laborales si se cumplió el objetivo diario, si faltan horas o si el día quedó vacío.
- **Google Calendar (solo lectura)**: Proyecta los eventos de tu calendario de Google en segundo plano como bloques translúcidos inamovibles (hasta 3 calendarios con colores). Autenticación segura mediante OAuth 2.0 Device Flow (sin necesidad de servidores locales).
- **Panel inferior multifunción**:
  - **Anillos (Sprint & Horas)**: Indicador de tiempo transcurrido del sprint y porcentaje de horas quemadas sobre el estimado disponible con desglose por ticket.
  - **Tabla de subtareas**: Visualización de subtareas asignadas con estado, estimaciones restantes y transiciones de estado directas.
  - **Heatmap mensual**: Vista de pájaro con totales diarios de Jira y Clockify coloreados por carga de trabajo. Clic en un día salta a esa semana.
- **Sincronización Jira → Clockify**: Botón con un clic para replicar automáticamente cada worklog en su proyecto mapeado de Clockify evitando duplicados.
- **Imputación 1 a 1 Clockify → Jira**: Botón directo en cada bloque de Clockify con detección automática de tickets (`PS-201`, `COMARB-45`, etc.) y confirmación interactiva para imputar horas de forma segura sin riesgo de duplicaciones masivas.

---

## 1. Aplicación de Escritorio Multiplataforma (Tauri / React)

Ubicada en `desktop/`. Es la versión más recomendada para usuarios de cualquier sistema operativo (Linux, Windows o macOS) que buscan una experiencia de **"2 clics y usar"** sin depender de plasmoides o librerías específicas de escritorio.

- **En Linux (ejecución directa)**:
  ```bash
  worklog-calendar
  ```
- **Compilar o probar en desarrollo**:
  ```bash
  cd desktop
  npm install
  npm run tauri dev
  ```
- **Generar instaladores release (Linux / Windows / macOS)**:
  ```bash
  cd desktop
  npm run tauri build
  ```

---

## 2. Instalación en KDE Plasma 6 (Plasmoide)

El plasmoide nativo de KDE Plasma 6 se encuentra en la subcarpeta `plasmoid/`. Es **QML puro** sobre Qt 6 y Kirigami, sin dependencias de compilación.

> **Diferencias con Plasma 5:**
> Si venías usando la versión antigua de Plasma 5, esta versión actualizada para **Plasma 6** incluye:
> - Migración completa de `metadata.desktop` a `metadata.json` (`KPlugin` / `X-Plasma-API-Minimum-Version: 6.0`).
> - Reemplazo de módulos deprecados (`PlasmaCore` y `PlasmaComponents 2`) por `org.kde.kirigami` y `org.kde.plasma.components` modernos.
> - Estructura raíz `PlasmoidItem` nativa con soporte robusto de popups en Wayland.
> - Instalación y actualización mediante `kpackagetool6`.

### Requisitos
- KDE Plasma 6.x (`plasma-workspace` y `kpackagetool6`).
- Credenciales de Jira / Clockify.

### Pasos de instalación
```bash
cd plasmoid
./install.sh            # Instala o actualiza el paquete en ~/.local/share/plasma/plasmoids
./install.sh --dev      # Instala mediante symlink (ideal para desarrollo)
./install.sh --uninstall # Desinstala el widget
```

Una vez instalado:
1. Hacé clic derecho en tu panel o escritorio de Plasma → **Añadir widgets…**
2. Buscá **Jira / Clockify Worklog Calendar** y arrastralo al panel o escritorio.
3. Hacé clic derecho sobre el ícono → **Configurar…** para cargar tus credenciales de Jira, Clockify o Google Calendar.

> **Nota:** La documentación detallada del plasmoide se encuentra en [`plasmoid/README.md`](plasmoid/README.md).

---

## 2. Instalación en GNOME (Ubuntu 24.04 / Debian)

La versión GTK 4 corre como aplicación completa y además integra un reloj flotante en la barra de estado superior.

### Dependencias
```bash
sudo apt install meson ninja-build valac \
  libgtk-4-dev libadwaita-1-dev libsoup-3.0-dev libjson-glib-dev libgee-0.8-dev \
  gnome-shell-extension-appindicator
```
(o ejecutá `./install.sh --deps`).

> Para el reloj en la barra superior de GNOME, habilitá la extensión de AppIndicators:
> ```bash
> gnome-extensions enable ubuntu-appindicators@ubuntu.com
> ```

### Compilar e instalar
```bash
./install.sh            # Instala en ~/.local (sin permisos root)
./install.sh --run      # Compila, instala y ejecuta
./install.sh --system   # Instala a nivel de sistema en /usr (requiere sudo)
./install.sh --uninstall
```

---

## 3. Instalación en Xfce / Xubuntu

La aplicación es **GTK 4 + libadwaita** independiente del escritorio y corre de forma nativa en Xfce sin extensiones extras.

```bash
./install-xfce.sh --deps   # Dependencias de compilación + soporte StatusNotifier de Xfce
./install-xfce.sh --run    # Compila, instala en ~/.local y ejecuta
```

En Xfce, agregá el elemento **"Status Notifier Plugin"** a tu panel para disfrutar del menú y ventana emergente del reloj.

---

## Documentación detallada

- [`docs/CONFIGURACION.md`](docs/CONFIGURACION.md) — Configuración general de preferencias.
- [`docs/JIRA.md`](docs/JIRA.md) — Configuración de Jira, endpoints y estrategias de Sprint.
- [`docs/CLOCKIFY.md`](docs/CLOCKIFY.md) — Configuración de API keys y mapeo de proyectos en Clockify.
- [`docs/GOOGLE_CALENDAR.md`](docs/GOOGLE_CALENDAR.md) — Guía paso a paso para configurar Google Calendar con OAuth Device Code.
- [`docs/SYSTEM_TRAY.md`](docs/SYSTEM_TRAY.md) — Detalles del reloj flotante en la bandeja del sistema y diferencias X11/Wayland.
- [`plasmoid/README.md`](plasmoid/README.md) — Guía específica del Plasmoide para KDE Plasma 6.

---

## Licencia

MIT — ver [LICENSE](LICENSE).

1. Instalalo (lo hace `install-xfce.sh --deps`), o a mano:
   ```bash
   apt search statusnotifier            # ver el paquete exacto
   sudo apt install xfce4-statusnotifier-plugin
   ```
   En Xubuntu 24.04 el `xfce4-panel` (4.18) suele traer soporte SNI, así que
   puede que ni haga falta instalar nada extra.
2. Agregalo al panel: clic derecho en el panel → **Panel → Agregar nuevos
   elementos…** → **"Status Notifier Plugin"** (o *Área de notificación*).

Ventaja de Xfce: el host de la bandeja respeta bien la diferencia
**izquierda/derecha**, así que el comportamiento es el diseñado —
**clic izquierdo → ventanita flotante**, **clic derecho → menú con Salir**
(en GNOME esa distinción es más caprichosa).

**Nota estética:** libadwaita usa decoración del lado del cliente (barra de
título integrada, estilo GNOME), así que la ventana se verá un poco distinta al
resto de tus apps Xfce. Es puramente visual; la funcionalidad es idéntica.

---

## Primer uso

1. Abrí la app → menú hamburguesa (↗ arriba a la derecha) → **Preferencias**
   (o el ⚙ del pie).
2. Pestaña **Jira**: cargá *Site URL*, *Email* y *API token*
   ([generá uno acá](https://id.atlassian.com/manage-profile/security/api-tokens)).
   Probá la conexión.
3. Pestaña **Clockify** (opcional): pegá tu *API key*
   (*Clockify → Profile → Settings → API*). El workspace se resuelve solo.
4. Cerrá Preferencias y tocá ↻ para sincronizar la semana.

La documentación detallada está en [`docs/`](docs/):

- [`docs/CONFIGURACION.md`](docs/CONFIGURACION.md) — todas las preferencias.
- [`docs/JIRA.md`](docs/JIRA.md) — endpoints, sprint y estrategias.
- [`docs/CLOCKIFY.md`](docs/CLOCKIFY.md) — API key, workspace, sync.

---

## Comportamiento en segundo plano y "Salir"

- Cerrar la ventana (✕ o desde el dock) **la oculta**; la app sigue viva en la
  barra superior. Esto se controla con la preferencia *Seguir en segundo plano
  al cerrar* (por defecto **on**).
- **Clic en el reloj blanco** → abre la **ventanita flotante**, un panel sin
  barra de título que aparece momentáneamente como un widget (estilo del
  calendario de la barra de GNOME). Se **cierra solo** al hacer clic afuera
  (pierde el foco) o con **Escape**; si abrís el editor de worklog desde
  adentro, la ventanita se queda abierta hasta que cerrás el editor.
- **Clic derecho en el reloj** → menú con *Mostrar reloj*, *Abrir aplicación*
  y **Salir**.
- *Salir* (o `Ctrl+Q`, o el menú de la app) cierra el proceso de verdad.

El **tamaño de la ventanita es configurable** (*Preferencias → General*). En
sesiones **X11** además se **ancla arriba a la derecha**, al lado del ícono; en
**Wayland** la posición la decide el compositor (GTK4 no permite que un cliente
se posicione solo). Detalles en [docs/SYSTEM_TRAY.md](docs/SYSTEM_TRAY.md).

Si desactivás *Seguir en segundo plano*, o el ícono de la barra, cerrar la
última ventana termina la app como cualquier programa normal.

---

## Arquitectura (resumen)

```
src/
  main.vala            Punto de entrada
  Application.vala     Adw.Application: orquesta ventanas, stores y el reloj
  Config.vala          Wrapper sobre GSettings
  Http.vala            Cliente async sobre libsoup3
  JiraStore.vala       Jira Cloud REST v3 (worklogs, sprint, subtareas, CRUD)
  ClockifyStore.vala   Clockify REST v1 (entries, proyectos, tags, CRUD, sync)
  Models.vala          Estructuras de datos
  Util.vala            Helpers de fecha/JSON/color
  CalendarGrid.vala    La planilla (Cairo + gestos)
  RingGauge.vala       Anillo donut animado
  SprintGauges.vala    Anillos Sprint + Horas
  MonthHeatmap.vala    Heatmap mensual
  SubtaskTable.vala    Tabla de subtareas
  Jira/ClockifyEditDialog.vala  Modales de crear/editar/borrar
  WorklogView.vala     Compositor de toda la UI (lo usan ambas ventanas)
  Windows.vala         MainWindow + PopupWindow
  PreferencesWindow.vala  Adw.PreferencesWindow
  TrayIcon.vala        StatusNotifierItem + dbusmenu (el reloj de la barra)
data/
  *.gschema.xml        Esquema de configuración
  app.desktop.in       Lanzador
  *.svg                Iconos (reloj blanco)
```

Los *stores* son la única fuente de verdad; cada uno emite `changed()` y la UI
se re-renderiza. Todo el I/O de red es asíncrono (no bloquea la UI).

---

## Licencia

MIT — ver [LICENSE](LICENSE).
