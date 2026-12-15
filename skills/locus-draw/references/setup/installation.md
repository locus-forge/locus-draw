# Install Draw and locate the skill

## Install Draw

1. Use Node.js `^20.19.0 || >=22.12.0` in the project that will hold the diagrams.
2. If Draw is missing, install the published package. When testing a candidate, set `DRAW_ARCHIVE` to the supplied tarball and use `npm install "$DRAW_ARCHIVE"` instead.
3. Add the optional engines only when the requested layout needs them.

```sh
npm install @locus-forge/locus-draw
# Optional engines for automatic graph layout
npm install @hpcc-js/wasm-graphviz@1.29.2 libavoid-js@0.5.0-beta.5
```

- The package includes the Excalidraw 0.18.1 export page, local fonts, layout assets and `playwright-core`. No Vite or Excalidraw package installation is needed.
- JS/TS scenes can export with the included resvg WASM library and packaged fonts. See [image export](../diagrams-js/authoring.md#export-a-scene-and-png).
- PlantUML transfer and legacy builds require Chromium. An explicit `--chromium` or `CHROMIUM_PATH` takes precedence over the Draw-managed shell and system browser. Never attach to a running user session.
- For ordinary PlantUML, check [transfer requirements](../diagrams-plantuml/authoring.md#run-a-build). Legacy source commands need neither PlantUML nor Java.

### Optional tools

`locus-draw doctor` prints JSON for detected tools, the automatic JS renderer
and PlantUML transfer readiness. It probes headless startup and checks the
PlantUML version without installing anything. Check Graphviz separately for
diagrams that need it. Setup is an operator action. Never download tools
during an export.

- `locus-draw setup chromium` reuses a working browser or installs the
  Playwright Chromium headless shell into Draw's per-user cache.
- `locus-draw setup remove chromium` deletes that cache's browser directory.
  This affects all Draw projects using that directory. System browsers and
  Playwright's general cache are untouched.
- `locus-draw setup java` and `locus-draw setup graphviz` use Homebrew,
  APT or WinGet. The system package manager may install additional dependencies.
  Draw never invokes sudo. If permissions or package agreements prevent an
  unattended install, use the system package manager directly, refresh PATH
  and run `locus-draw doctor` again.
- `locus-draw setup plantuml` checks Java and downloads a versioned JAR from
  Maven Central when no PlantUML installation exists. Draw verifies the
  archive and its version before publishing it to the per-user cache.

Draw's cache is the `locus-draw` directory under the user's macOS Library
Caches, Windows local application data or Linux XDG cache (default `~/.cache`).
Uninstalling the npm package preserves these downloads.

### Projects without local `node_modules`

Node ESM ignores global installs and `NODE_PATH`, and `npx -p` only extends
`PATH` without enabling bare ESM imports. Never hardcode a machine-specific
`file:///.../.nvm/.../dist/index.js` path in a diagram script.

When Draw is installed globally (`npm install -g @locus-forge/locus-draw`) and
the repository has no `package.json` or local `node_modules`, load the root API
(including `layout`) in one `createRequire` call inside your `.mjs` script:

```js
import { createRequire } from "node:module";
const { Scene, nodeCard, layout } = createRequire(import.meta.url)("@locus-forge/locus-draw");
```

Run with `NODE_PATH` set to the matching global root (`node` and `npm` must
belong to the same installation; a nearer local `node_modules` takes precedence
when present):

```sh
# POSIX shell
NODE_PATH="$(npm root -g)" node diagram.mjs out/diagram
```

```powershell
# PowerShell
$env:NODE_PATH = (npm root -g); node diagram.mjs out/diagram
```

Keep a local project install for typed `.ts` scripts.

## Locate the installed skill

Resolve the packaged skill path from the consuming project (or with `NODE_PATH`
for a global install), not a neighbouring source checkout:

```sh
# Local project install
node -p 'require.resolve("@locus-forge/locus-draw/skill")'

# Global install without local node_modules (POSIX shell; PowerShell: set $env:NODE_PATH first)
NODE_PATH="$(npm root -g)" node -p 'require.resolve("@locus-forge/locus-draw/skill")'
```

Read the returned `SKILL.md` filesystem path as Markdown.
