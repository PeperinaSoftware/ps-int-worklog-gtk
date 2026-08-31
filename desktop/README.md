# Worklog Calendar Desktop (Tauri + React)

Aplicación de escritorio multiplataforma (Linux, Windows, macOS) para gestión y registro visual de horas entre **Jira** (Multi-instancia) y **Clockify**, con soporte de Google Calendar.

---

## Características Principales

- **Multiplataforma y Cero Fricción (2 clics)**:
  - Funciona de forma nativa en **Linux** (CachyOS, Arch, Ubuntu, Fedora, etc.), **Windows** y **macOS**.
  - Sin dependencias pesadas ni servidores web locales requeridos.
- **Multi-Jira (Jira 1 y Jira 2)**:
  - Conexión a 2 instancias independientes simultáneas (ej. `COMARB` y `TOYOTA` / `Peperina`).
  - Nombres, etiquetas y colores personalizables.
  - Selección rápida de tickets recientes e histórico de casos cerrados en el modal de imputación.
- **Integración con Clockify**:
  - Sincronización de entradas de tiempo, proyectos con colores y tags.
  - Color personalizado para bloques de Clockify.
- **Imputación interactiva 1 a 1 (Clockify → Jira)**:
  - Botón directo (`→`) en cada bloque de Clockify.
  - Detección inteligente de tickets (`PS-215`, `CP-1234`, etc.) en la descripción y pre-selección del Jira correspondiente tras validación en tiempo real.
- **Sincronización Jira → Clockify**:
  - Replicación en 1 clic de worklogs de Jira hacia Clockify evitando duplicados.
- **Control de Horas y Productividad**:
  - **Daily Goal**: Alertas visuales diarias (verde si se cumplió el objetivo, ámbar/rojo si faltan horas).
  - **Desglose semanal (Tooltip)**: Al posar el mouse sobre el total en el pie de página, muestra la tabla detallada de horas por ticket y proyecto.
- **Panel Inferior**:
  - Anillos animados de progreso de Sprint y Horas.
  - Tabla de subtareas y tickets asignados.
  - Heatmap mensual interactivo para navegar semanas.
- **Auto-Sync configurable**: Intervalos de 30s, 60s, 2m, 5m, 15m o solo manual.
- **Importación Automática**: En el primer inicio en Linux, detecta y precarga automáticamente tus credenciales y sitios existentes sin tener que volver a escribirlos.

---

## Cómo ejecutar en Linux (CachyOS / Arch / Ubuntu / Fedora)

### Ejecución directa instalada:
El binario ya está compilado y disponible en tu sistema:
```bash
worklog-calendar
```
O desde el menú de aplicaciones de tu escritorio buscando **"Worklog Calendar"**.

---

## 🚀 Despliegue y Nuevos Releases (GitHub Actions)

El proyecto cuenta con un workflow automatizado en **GitHub Actions** (`.github/workflows/release.yml`) que compila en paralelo para **Windows**, **Linux** y **macOS**, publicando los instaladores listos en [Releases de GitHub](https://github.com/PeperinaSoftware/ps-int-worklog-gtk/releases).

### Pasos para publicar una nueva versión:

1. **Sincronizar versión (1 a 1):**
   Actualizar `"version": "X.Y.Z"` en `desktop/package.json` y `desktop/src-tauri/tauri.conf.json` para que coincida exactamente con el tag a crear.

2. **Guardar y pushear cambios a la rama:**
   ```bash
   git add .
   git commit -m "feat: mejoras aplicadas"
   git push origin feature/tauri-desktop
   ```

3. **Crear y pushear el Tag de versión (ejemplo `v1.1.0`):**
   ```bash
   git tag v1.1.0
   git push origin v1.1.0
   ```

4. **Descargar y probar:**
   En ~5 minutos el release estará publicado con todos los paquetes (`.exe`, `.msi`, `.AppImage`, `.deb`, `.rpm`, `.dmg`).

---

## 🔍 Guía de Diagnóstico y Resolución de Problemas (Troubleshooting)

### macOS: La aplicación no abre o se cierra al iniciar
1. **Quitar la cuarentena de Apple (Gatekeeper):**
   ```bash
   xattr -cr "/Applications/Worklog Calendar.app"
   ```
2. **Obtener logs en Terminal:**
   ```bash
   RUST_BACKTRACE=1 "/Applications/Worklog Calendar.app/Contents/MacOS/worklog-calendar"
   ```

### Windows / Linux: Error al conectar con Jira
- Asegúrate de incluir `https://` en la URL del sitio.
- Copia el token completo de Atlassian sin espacios antes ni después.
- Utiliza el botón **"Probar Conexión"** en Ajustes para ver el código de error HTTP devuelto por Atlassian.

---

## Desarrollo y Compilación desde Código Fuente

### Requisitos previos:
- **Node.js** v18+ y **npm**
- **Rust** y **Cargo** (1.75+)
- Librería del sistema WebKit2GTK:
  - Arch/CachyOS: `sudo pacman -S webkit2gtk-4.1`
  - Ubuntu/Debian: `sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev`
  - Fedora: `sudo dnf install webkit2gtk4.1-devel gtk3-devel libsoup3-devel`

### Pasos:

1. Instalar dependencias web:
   ```bash
   cd desktop
   npm install
   ```

2. Ejecutar en modo desarrollo:
   ```bash
   npm run tauri dev
   ```

3. Compilar instaladores / binario release:
   ```bash
   npm run tauri build
   ```
   Los ejecutables y paquetes (`.deb`, `.rpm`, binario independiente) quedarán listos en `src-tauri/target/release/`.

---

## Compilación para Windows (.exe / .msi)

En una máquina con Windows o mediante GitHub Actions:
```cmd
cd desktop
npm install
npm run tauri build
```
Generará el instalador `Worklog Calendar_1.0.0_x64_en-US.msi` o `.exe` para instalación en 2 clics.
