#!/bin/sh
set -eu

if [ "$#" -ne 1 ] || [ -z "${CHROMIUM_PATH:-}" ]; then
  echo 'Usage: CHROMIUM_PATH=<executable> sh scripts/rebuild-skill-examples.sh <new-output-directory>' >&2
  exit 2
fi

cd "$(dirname "$0")/.."
asset_root=skills/locus-draw/assets
cli=dist/bin/locus-draw.js
test -f "$cli" || { echo 'Run npm run build first.' >&2; exit 2; }
mkdir -p -- "$(dirname -- "$1")"
mkdir -- "$1"
out="$(cd -- "$1" && pwd)"
plantuml="$(command -v "${LOCUS_DRAW_PLANTUML:-plantuml}")"
case "$plantuml" in
  /*) ;;
  *) plantuml="$PWD/$plantuml" ;;
esac

for source in "$asset_root"/types/*/plantuml.puml; do
  slug="$(basename "$(dirname "$source")")"
  target="$out/types/$slug"
  node "$cli" build --source "$source" --out-dir "$target/transfer" --chromium "$CHROMIUM_PATH"
  (cd "$(dirname "$source")" && "$plantuml" --no-error-image -tpng -pipe < plantuml.puml) > "$target/native.png"
  test -s "$target/native.png"
done

for source in "$asset_root"/types/*/draw-code.mjs; do
  slug="$(basename "$(dirname "$source")")"
  target="$out/types/$slug"
  mkdir -p -- "$target"
  node "$source" "$target/draw-code.excalidraw"
done

node "$asset_root/types/pyramid/draw-code.mjs" --funnel "$out/types/pyramid/funnel.excalidraw"

for source in "$asset_root"/examples/*.puml; do
  stem="$(basename "$source" .puml)"
  node "$cli" build --source "$source" --out-dir "$out/legacy/$stem" --chromium "$CHROMIUM_PATH" --mode legacy
done
node "$asset_root/examples/minimal.mjs" "$out/legacy/minimal-js.excalidraw"

node scripts/render-skill-scenes.mjs "$out"/types/*/draw-code.excalidraw "$out/types/pyramid/funnel.excalidraw" "$out/legacy/minimal-js.excalidraw"
