#!/usr/bin/env node
// Build the export page that `locus-draw build` serves, so the installed CLI
// needs neither Vite nor the browser-side npm dependencies at run time.
// Run after `tsc`: the page entry is the compiled dist/standalone/browser/browserClient.js.
import { appendFile, cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, normalizePath } from "vite";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const require = createRequire(join(root, "package.json"));
const entryDir = join(root, "dist/standalone/browser");
const outDir = join(root, "dist/standalone-client");
const EXCALIDRAW_VERSION = "0.18.1";

const excalidrawRoot = dirname(dirname(dirname(require.resolve("@excalidraw/excalidraw"))));
const excalidraw = JSON.parse(await readFile(join(excalidrawRoot, "package.json"), "utf8"));
if (excalidraw.version !== EXCALIDRAW_VERSION)
  throw new Error(`The export page requires Excalidraw ${EXCALIDRAW_VERSION}, found ${excalidraw.version}.`);
if (!existsSync(join(entryDir, "browserClient.js")))
  throw new Error("Compile the package with tsc before building the export page.");

// Serve the pinned editor’s font subsets locally, including the default JS typeface Excalifont.
const { prepareLayoutAssets } = await import(join(root, "dist/graph-layout/prepare-assets.js"));
const publicDir = await mkdtemp(join(tmpdir(), "locus-draw-client-public-"));
const html = join(entryDir, "client.html");
try {
  await prepareLayoutAssets(join(publicDir, "layout-runtime"));
  await cp(join(excalidrawRoot, "dist/prod/fonts"), join(publicDir, "fonts"), { recursive: true });
  await cp(join(root, "src/standalone/Excalifont-LICENSE.txt"), join(publicDir, "fonts/Excalifont/LICENSE.txt"));
  await writeFile(html,
    '<!doctype html><meta charset="utf-8"><title>Locus Draw build</title>\n'
    + '<script type="module" src="./browserClient.js"></script>\n');
  await build({
    configFile: false,
    root: entryDir,
    base: "/",
    publicDir,
    logLevel: "warn",
    resolve: { dedupe: ["react", "react-dom", "@excalidraw/excalidraw"] },
    plugins: [{
      // Excalidraw loads Mermaid only for its editor dialog; the export page never opens it.
      name: "draw-without-mermaid",
      enforce: "pre",
      resolveId: (id) => (id === "@excalidraw/mermaid-to-excalidraw" ? "\0draw-mermaid-stub" : null),
      load: (id) => (id === "\0draw-mermaid-stub"
        ? "export const parseMermaidToExcalidraw = async () => { throw new Error('Mermaid is not part of the Locus Draw export page.'); };"
        : null),
    }, {
      // The pinned editor bundles its hosted Firebase settings in an env object.
      // The local export page uses no Firebase service.
      name: "draw-offline-firebase-config",
      transform(code, id) {
        if (!id.startsWith(normalizePath(excalidrawRoot) + "/") || !code.includes("VITE_APP_FIREBASE_CONFIG")) return null;
        return code.replace(/\bVITE_APP_FIREBASE_CONFIG:'[^']*'/, 'VITE_APP_FIREBASE_CONFIG:"{}"');
      },
    }],
    build: {
      outDir,
      emptyOutDir: true,
      license: { fileName: "THIRD_PARTY_NOTICES.md" },
      reportCompressedSize: false,
      chunkSizeWarningLimit: 20000,
      rollupOptions: {
        input: html,
        // Excalidraw's UI packages carry "use client" directives that a page bundle ignores.
        onwarn(warning, warn) {
          if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
        },
        // Keep the LGPL library in its own replaceable file next to its licence.
        output: { manualChunks: (id) => (id.includes("/node_modules/libavoid-js/") ? "libavoid" : undefined) },
      },
    },
  });
} finally {
  await rm(publicDir, { recursive: true, force: true });
  await rm(html, { force: true });
}

// Some package tarballs omit their license text. Fonts are copied outside the module graph.
const upstreamLicenses = await readFile(new URL("./renderer-upstream-licenses.txt", import.meta.url), "utf8");
const fontNotices = await readFile(new URL("./renderer-font-notices.txt", import.meta.url), "utf8");
await appendFile(join(outDir, "THIRD_PARTY_NOTICES.md"),
  `\n## Additional upstream licenses\n\n${upstreamLicenses}\n## Renderer fonts\n\n${fontNotices}`);
await writeFile(join(outDir, "draw-client.json"), `${JSON.stringify({ entry: "client.html", excalidraw: excalidraw.version }, null, 2)}\n`);
