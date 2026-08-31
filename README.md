# Worklog Calendar Suite (Multiplataforma)

Aplicación de escritorio multiplataforma (Linux, Windows, macOS) para gestión y registro visual de horas entre **Jira** (Multi-instancia) y **Clockify**, con soporte de **Google Calendar**, **panel de sprint con anillos de progreso**, **heatmap mensual** y **tabla de tareas**.

---

## 🚀 Descargas e Instalación Directa (Sin compilar)

Los binarios precompilados están disponibles para descarga en la pestaña de **[Releases de GitHub](https://github.com/PeperinaSoftware/ps-int-worklog-gtk/releases)**:

| Sistema Operativo | Archivo descargable | Método de instalación |
|---|---|---|
| **Windows 10 / 11** | `Worklog Calendar_..._x64_en-US.msi` o `.exe` | Doble clic y seguir el asistente (2 clics). |
| **Linux (Ubuntu / Debian / Mint)** | `worklog-calendar_..._amd64.deb` | `sudo dpkg -i worklog-calendar_*.deb` o doble clic desde el explorador. |
| **Linux (Fedora / RHEL / openSUSE)** | `worklog-calendar-...-1.x86_64.rpm` | `sudo rpm -i worklog-calendar-*.rpm` |
| **Linux (CachyOS / Arch / Binario universal)** | `worklog-calendar` (binario ejecutable) | Copiar a `~/.local/bin/` y ejecutar directamente: `worklog-calendar`. |
| **macOS (Apple Silicon & Intel)** | `Worklog Calendar_..._universal.dmg` | Abrir `.dmg` y arrastrar a la carpeta Aplicaciones. |

---

## Características Principales

- **Multiplataforma Nativa (2 clics y usar)**:
  - Funciona de forma nativa en **Linux**, **Windows 10/11** y **macOS** sin dependencias pesadas de contenedores ni servidores locales.
  - Soporte de temas: **Oscuro (Dark)**, **Claro (Light)** y **Automático (Detección por Sistema)** con botón de alternancia rápida.
- **Grilla interactiva semanal**: Slots de 30 minutos, modo 9h (09:00–18:00) o 24 horas. Arrastra para crear, redimensionar bordes o mover bloques de día y hora.
- **Apertura de tickets en el navegador (1 clic)**:
  - En el calendario, en el modal de imputación, en la tabla de tareas y en el desglose semanal, los códigos de ticket (`PS-215`, `COMARB-45`, etc.) son interactivos y abren el caso correspondiente directamente en tu Jira.
- **Enlaces rápidos en el pie de página**: Accesos directos a tus instancias de Jira 1, Jira 2, Clockify Tracker y Google Calendar.
- **Multi-Jira Inteligente (Jira 1 y Jira 2)**:
  - Conexión a 2 instancias independientes simultáneas (ej. `COMARB` y `TOYOTA` / `Peperina`).
  - Nombres/etiquetas, colores y consultas JQL personalizables para cada una.
  - Selección rápida de tickets recientes e histórico de casos cerrados en el modal de imputación.
- **Integración con Clockify**:
  - Sincronización de entradas de tiempo, proyectos y etiquetas con color unificado y configurable.
- **Imputación interactiva 1 a 1 (Clockify → Jira)**:
  - Botón directo (`→`) en cada bloque de Clockify.
  - Detección inteligente de tickets en la descripción y pre-selección automática del Jira correspondiente tras validación en tiempo real.
- **Sincronización Jira → Clockify**: Replicación en 1 clic de worklogs de Jira hacia Clockify evitando duplicados.
- **Google Calendar (solo lectura)**: Proyección de eventos de hasta 3 calendarios de Google con colores individuales y auto-detección de calendarios de la cuenta.
- **Control de Horas y Productividad**:
  - **Daily Goal**: Alertas visuales diarias (verde si se cumplió el objetivo, ámbar/rojo si faltan horas).
  - **Desglose semanal (Tooltip)**: Al posar el mouse sobre el total en el pie de página, muestra la tabla detallada de horas por ticket y proyecto.
- **Panel Inferior Multifunción**:
  - **Anillos (Sprint & Horas)**: Indicador de tiempo transcurrido del sprint y porcentaje de horas quemadas sobre el estimado disponible con desglose por ticket.
  - **Tabla de tareas adaptativa**: Visualización de subtareas y tickets asignados con detección automática de tipo (Subtareas de Sprint vs Tickets/Tareas) según el Jira seleccionado.
  - **Heatmap mensual combinado**: Matriz completa con totales diarios de Clockify y Jira coloreados por carga de trabajo. Clic en cualquier día salta directamente a esa semana.
- **Auto-Sync configurable**: Intervalos de 30s, 60s, 2m, 5m, 15m o solo manual.
- **Seguridad y Privacidad Local**: Los tokens (PATs) y credenciales se almacenan exclusivamente de forma local y cifrada en el directorio de configuración del usuario (`~/.config/worklog-calendar/config.json` en Linux, `%APPDATA%\worklog-calendar\config.json` en Windows, `~/Library/Application Support/worklog-calendar/config.json` en macOS) sin servidores intermediarios ni telemetría.

---

## 🚀 Despliegue y Nuevos Releases (CI/CD Automático)

El proyecto cuenta con un flujo automatizado en **GitHub Actions** (`.github/workflows/release.yml`) que compila en paralelo para **Windows**, **Linux** y **macOS**, publicando los instaladores directamente en la pestaña **Releases**.

### ¿Cómo publicar una nueva versión?

1. **Sincronizar el número de versión (Importante):**
   Asegúrate de que la versión en `desktop/package.json` y `desktop/src-tauri/tauri.conf.json` coincida con la que vas a publicar (ejemplo: `"version": "1.1.0"`).

2. **Haz tus cambios y súbelos a tu rama de trabajo:**
   ```bash
   git add .
   git commit -m "feat: descripción de los cambios"
   git push origin feature/tauri-desktop
   ```

3. **Crea y sube el Tag con el mismo número de versión (ejemplo `v1.1.0`):**
   ```bash
   git tag v1.1.0
   git push origin v1.1.0
   ```

4. **¡Listo!** GitHub Actions detectará el tag automáticamente y en ~5 minutos generará y adjuntará todos los instaladores en [Releases de GitHub](https://github.com/PeperinaSoftware/ps-int-worklog-gtk/releases):
   - **Windows:** `.exe` (instalador directo) y `.msi`
   - **Linux:** `.AppImage` (universal sin dependencias), `.deb` (Ubuntu/Debian) y `.rpm` (Fedora/RedHat)
   - **macOS:** `.dmg` (Universal para Intel y Apple Silicon M1/M2/M3)

> **Nota:** Los `git push` normales a la rama **no** compilan ni crean releases, evitando consumir minutos innecesarios. Solo se dispara el proceso al pushear un tag (`v*`) o mediante el botón manual **"Run workflow"** en la pestaña *Actions* de GitHub.

---

## 🔍 Guía de Diagnóstico y Resolución de Problemas (Troubleshooting)

### macOS: La aplicación no abre o se cierra al iniciar
1. **Quitar la marca de cuarentena de Apple (Gatekeeper):**
   Al ser un binario distribuido fuera de la Mac App Store, macOS bloquea la ejecución por defecto. Abre la **Terminal** y ejecuta:
   ```bash
   xattr -cr "/Applications/Worklog Calendar.app"
   ```
2. **Obtener logs detallados de error en Terminal:**
   Si la app sigue sin abrir, ejecútala directamente desde la terminal para ver los mensajes de Rust / WebKit:
   ```bash
   RUST_BACKTRACE=1 "/Applications/Worklog Calendar.app/Contents/MacOS/worklog-calendar"
   ```

### Windows / Linux: "Error al conectar con Jira"
1. **Prefijo de URL:** Verifica que la URL contenga `https://` (ej. `https://comarb.atlassian.net/` o `https://peperina-software.atlassian.net/`).
2. **API Token:** Copia el token completo de Atlassian sin espacios accidentales al inicio o al final.
3. **Botón Probar Conexión:** En los ajustes de la aplicación, el botón *Probar Conexión* te indicará el código de respuesta exacto de Atlassian (`HTTP 401` = token inválido o expirado, `HTTP 404` = URL incorrecta).

---

## 🛠️ Desarrollo y Compilación desde Código Fuente

### Requisitos previos:
- **Node.js** v18+ y **npm**
- **Rust** y **Cargo** (1.75+)
- Librería WebKit2GTK (solo en Linux):
  - Arch / CachyOS: `sudo pacman -S webkit2gtk-4.1`
  - Ubuntu / Debian: `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev`
  - Fedora: `sudo dnf install webkit2gtk4.1-devel gtk3-devel libsoup3-devel`

### Pasos de compilación:

1. **Instalar dependencias de frontend**:
   ```bash
   cd desktop
   npm install
   ```

2. **Ejecutar en modo desarrollo**:
   ```bash
   npm run tauri dev
   ```

3. **Compilar instaladores y binario release**:
   ```bash
   npm run tauri build
   ```
   Los ejecutables y paquetes (`.deb`, `.rpm`, `.msi`, binario independiente) quedarán disponibles en `desktop/src-tauri/target/release/`.

---

## Otras Implementaciones en este Repositorio

Si utilizas entornos específicos, el repositorio conserva las siguientes carpetas:
- `plasmoid/`: Plasmoide nativo para **KDE Plasma 6** (Qt 6 / Kirigami).
- `src/`: Aplicación en **GTK 4 / libadwaita** para entornos GNOME antiguos.
