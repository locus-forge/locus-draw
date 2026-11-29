// Export saved Excalidraw scenes to PNG with the Excalidraw 0.18.1 renderer that
// Draw uses. Maintainer tool for the skill examples and blind authoring checks.
//
// Run from the built Draw checkout or a consumer with Draw, Vite and Excalidraw:
//   node render-scenes.mjs --chromium "$CHROMIUM_PATH" a.excalidraw [b.excalidraw ...]
// Each PNG is written next to its scene with the same base name.
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const flag = args.indexOf("--chromium");
const chromiumPath = flag >= 0 ? args[flag + 1] : process.env.CHROMIUM_PATH;
const scenes = [...args];
if (flag >= 0) scenes.splice(flag, 2);
if (!chromiumPath || scenes.length === 0) {
  console.error("Usage: node render-scenes.mjs --chromium <executable> <scene.excalidraw>...");
  process.exit(2);
}
await access(chromiumPath, constants.X_OK);

// Resolve the renderer through Draw so the package and the helper use one version.
const projectRequire = createRequire(join(process.cwd(), "package.json"));
const drawRequire = createRequire(projectRequire.resolve("@locus-forge/locus-draw/package.json"));
const excalidrawRoot = dirname(dirname(dirname(drawRequire.resolve("@excalidraw/excalidraw"))));
const renderer = JSON.parse(await readFile(join(excalidrawRoot, "package.json"), "utf8"));
if (renderer.version !== "0.18.1") throw new Error(`Expected Excalidraw 0.18.1, found ${renderer.version}.`);
const load = async (name) => {
  const module = await import(pathToFileURL(drawRequire.resolve(name)).href);
  return module.default ?? module;
};
const { createServer } = await load("vite");
const { chromium } = await load("playwright-core");

const temporary = await mkdtemp(join(tmpdir(), "draw-render-"));
// The client must sit inside the consumer so Vite resolves its bare imports there.
const clientDir = await mkdtemp(join(process.cwd(), ".draw-render-"));
let server, browser;
try {
  const publicDir = join(temporary, "public");
  await mkdir(publicDir);
  await cp(join(excalidrawRoot, "dist/prod/fonts"), join(publicDir, "fonts"), { recursive: true });
  const client = join(clientDir, "client.js");
  await writeFile(client, `
import { loadSceneFonts } from "@locus-forge/locus-draw/scene/browser";
window.EXCALIDRAW_ASSET_PATH = "/";
window.__renderScene = async (scene) => {
  const { restore, exportToBlob } = await import("@excalidraw/excalidraw");
  await loadSceneFonts(scene.elements);
  const restored = restore(structuredClone(scene), null, null, { repairBindings: true });
  const blob = await exportToBlob({
    elements: restored.elements,
    appState: { ...restored.appState, exportBackground: true },
    files: restored.files,
    mimeType: "image/png",
    exportPadding: 24,
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  return btoa(binary);
};
`);
  server = await createServer({
    configFile: false,
    root: process.cwd(),
    publicDir,
    cacheDir: join(temporary, "vite-cache"),
    resolve: { dedupe: ["react", "react-dom", "@excalidraw/excalidraw"] },
    // Pre-bundle every bare import up front: a late optimizer run breaks in-flight imports.
    optimizeDeps: {
      include: [
        "react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime",
        "@excalidraw/excalidraw", "roughjs", "@locus-forge/locus-draw/scene/browser",
      ],
    },
    logLevel: "error",
    server: { host: "127.0.0.1" },
    plugins: [{
      name: "draw-render",
      configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          if (request.url !== "/__render.html") return next();
          response.setHeader("Content-Type", "text/html");
          response.end(`<!doctype html><meta charset="utf-8"><title>Render</title><script type="module" src="/@fs${client}"></script>`);
        });
      },
    }],
  });
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({ executablePath: resolve(chromiumPath), headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  // Fonts and code come from this installation only.
  await page.route("**/*", (route) => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
  await page.goto(`${origin}/__render.html`, { waitUntil: "load" });
  await page.waitForFunction(() => typeof window.__renderScene === "function", null, { timeout: 60000 });
  for (const path of scenes) {
    const scene = JSON.parse(await readFile(path, "utf8"));
    const png = await page.evaluate((input) => window.__renderScene(input), scene);
    const target = path.replace(/\.excalidraw$/u, "") + ".png";
    await writeFile(target, Buffer.from(png, "base64"));
    console.log(JSON.stringify({ scene: path, png: target }));
  }
  if (failures.length) throw new Error(failures.join("\n"));
} finally {
  await browser?.close();
  server?.httpServer?.closeAllConnections();
  await server?.close();
  await rm(clientDir, { recursive: true, force: true });
  await rm(temporary, { recursive: true, force: true });
}
