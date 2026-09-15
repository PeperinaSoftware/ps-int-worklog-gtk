#!/usr/bin/env bash
# Worklog Calendar — asistente de Release (genérico para cualquier persona del equipo)
#
# Qué hace:
#   1) Consulta el último tag en GitHub (remoto origin)
#   2) Sugiere la siguiente versión (ej. v1.0.5 → 1.0.6)
#   3) Actualiza package.json, tauri.conf.json, Cargo.toml y el footer
#   4) Commit + push de la rama actual
#   5) Tag vX.Y.Z + push del tag → dispara GitHub Actions (Releases)
#
# Uso (desde la carpeta desktop/):
#   ./bump-version.sh
#   ./bump-version.sh 1.0.6
#   ./bump-version.sh 1.0.6 "feat(desktop): descripción del cambio"
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$ROOT/.." && pwd)"
cd "$ROOT"

echo "============================================"
echo "  Worklog Calendar — Release helper"
echo "============================================"

# --- Último tag en la nube (origin), no solo local ---
echo "→ Consultando tags en GitHub (origin)…"
cd "$REPO"
if ! git remote get-url origin >/dev/null 2>&1; then
  echo "Error: no hay remote 'origin'. Cloná el repo por SSH/HTTPS primero."
  exit 1
fi

# Trae tags sin mezclar commits (seguro para cualquier rama)
git fetch origin --tags --quiet 2>/dev/null || git fetch origin --tags

LAST_TAG="$(git tag -l 'v*' | sed 's/^v//' | sort -V | tail -1)"
if [[ -z "$LAST_TAG" ]]; then
  LAST_TAG_DISPLAY="(ninguno aún)"
  SUGGEST="1.0.0"
else
  LAST_TAG_DISPLAY="v$LAST_TAG"
  SUGGEST="$(python3 - <<PY
v = "$LAST_TAG".split(".")
major, minor, patch = int(v[0]), int(v[1]), int(v[2].split("-")[0])
print(f"{major}.{minor}.{patch + 1}")
PY
)"
fi
cd "$ROOT"

CURRENT_PKG="$(python3 -c "import json; print(json.load(open('package.json'))['version'])")"
BRANCH="$(cd "$REPO" && git branch --show-current)"

VER="${1:-}"
MSG="${2:-}"

echo ""
echo "  Rama actual              : $BRANCH"
echo "  Versión en el código     : $CURRENT_PKG"
echo "  Último tag en GitHub     : $LAST_TAG_DISPLAY"
echo "  Siguiente sugerida       : $SUGGEST"
echo ""

if [[ -z "$VER" ]]; then
  read -r -p "Nueva versión [$SUGGEST]: " VER
  VER="${VER:-$SUGGEST}"
fi

if [[ ! "$VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?$ ]]; then
  echo "Error: versión inválida ($VER). Formato: X.Y.Z  (ejemplo: 1.0.6)"
  exit 1
fi

# Evitar publicar un número que ya existe en la nube
if [[ -n "$LAST_TAG" ]]; then
  EXISTS="$(cd "$REPO" && git tag -l "v$VER")"
  if [[ -n "$EXISTS" ]]; then
    echo "Error: el tag v$VER ya existe en GitHub."
    echo "Usá la sugerida ($SUGGEST) u otro número mayor."
    exit 1
  fi
fi

if [[ -z "$MSG" ]]; then
  DEFAULT_MSG="chore(desktop): release v$VER"
  echo ""
  echo "Mensaje de commit (Enter = default):"
  echo "  $DEFAULT_MSG"
  read -r -p "> " MSG
  MSG="${MSG:-$DEFAULT_MSG}"
fi

echo ""
echo "Resumen:"
echo "  1. Bump de versión     → $VER"
echo "  2. git commit          → $MSG"
echo "  3. git push            → origin/$BRANCH"
echo "  4. git tag + push      → v$VER  (dispara el Release en GitHub Actions)"
echo ""
read -r -p "¿Continuar? [y/N]: " CONFIRM
if [[ ! "$CONFIRM" =~ ^[yY]$ ]]; then
  echo "Cancelado. No se subió nada."
  exit 0
fi

# --- 1) Bump archivos ---
echo ""
echo "→ Actualizando versión a $VER…"
npm version "$VER" --no-git-tag-version --allow-same-version >/dev/null

python3 - <<PY
import json
from pathlib import Path
p = Path("src-tauri/tauri.conf.json")
data = json.loads(p.read_text())
data["version"] = "$VER"
p.write_text(json.dumps(data, indent=2) + "\n")
print("  ✓ tauri.conf.json")
PY

python3 - <<PY
from pathlib import Path
p = Path("src-tauri/Cargo.toml")
lines = p.read_text().splitlines(True)
out, replaced = [], False
for line in lines:
    if not replaced and line.startswith("version = "):
        out.append('version = "$VER"\n')
        replaced = True
    else:
        out.append(line)
p.write_text("".join(out))
print("  ✓ Cargo.toml")
PY

cat > src/version.ts <<EOF
/** Debe coincidir con package.json, tauri.conf.json y Cargo.toml */
export const APP_VERSION = '$VER';
EOF
echo "  ✓ src/version.ts (footer de la app)"

# --- 2) Commit ---
cd "$REPO"
echo ""
echo "→ Commit en rama $BRANCH…"
git add -A
if git diff --cached --quiet; then
  echo "  (sin cambios nuevos; la versión ya estaba alineada)"
else
  git commit -m "$MSG"
fi

# --- 3) Push rama ---
echo ""
echo "→ Push → origin/$BRANCH …"
git push -u origin "$BRANCH"

# --- 4) Tag ---
TAG="v$VER"
echo ""
echo "→ Creando tag $TAG y subiéndolo a GitHub…"
git tag "$TAG"
git push origin "$TAG"

echo ""
echo "============================================"
echo "  Listo: $TAG publicado"
echo "============================================"
echo "  Actions : https://github.com/PeperinaSoftware/ps-int-worklog-gtk/actions"
echo "  Release : https://github.com/PeperinaSoftware/ps-int-worklog-gtk/releases/tag/$TAG"
echo ""
echo "En ~5–10 minutos GitHub Actions deja los instaladores"
echo "(Windows .exe/.msi, Linux .AppImage/.deb/.rpm, macOS .dmg)."
echo ""
echo "Cualquier persona del equipo puede repetir este flujo con:"
echo "  cd desktop && ./bump-version.sh"
