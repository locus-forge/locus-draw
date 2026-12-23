import { createRequire } from "node:module";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import type { ExcalidrawSceneObject } from "../../authoring/scene.js";
import { resolveHtmlColor } from "../../html/color.js";
import { normalizeScene, type NormalizedImage } from "../../html/normalize.js";
import { paintStaticSvg } from "../../html/svgRenderer.js";
import { rasterDimensions } from "../../limits.js";
import { DrawSourceError } from "../../source/errors.js";
import { CLIENT_ROOT } from "./clientServer.js";

const RESVG_INIT_KEY = Symbol.for("@locus-forge/locus-draw/resvg-init");
const fonts = new Map<string, Promise<Uint8Array[]>>();

function resvgInitMap(): WeakMap<typeof initWasm, Promise<void>> {
  const store = globalThis as Record<PropertyKey, unknown>;
  let map = store[RESVG_INIT_KEY];
  if (!(map instanceof WeakMap)) {
    map = new WeakMap<typeof initWasm, Promise<void>>();
    store[RESVG_INIT_KEY] = map;
  }
  return map as WeakMap<typeof initWasm, Promise<void>>;
}

function ensureResvgInitialized(): Promise<void> {
  const map = resvgInitMap();
  const existing = map.get(initWasm);
  if (existing) return existing;
  const pending = (async () => {
    const wasmBytes = await readFile(createRequire(import.meta.url).resolve("@resvg/resvg-wasm/index_bg.wasm"));
    try {
      await initWasm(wasmBytes);
    } catch (error) {
      if (!(error instanceof Error && error.message.includes("Already initialized"))) throw error;
    }
  })().catch(error => {
    if (map.get(initWasm) === pending) map.delete(initWasm);
    throw error;
  });
  map.set(initWasm, pending);
  return pending;
}

async function loadFonts(folder: string) {
  const directory = join(CLIENT_ROOT, "fonts", folder);
  const files = (await readdir(directory)).filter(name => name.endsWith(".woff2")).sort();
  if (!files.length) throw new Error(`No packaged fonts in ${folder}.`);
  return Promise.all(files.map(async name => new Uint8Array(await readFile(join(directory, name)))));
}

function fontBuffers(folder: string) {
  const buffers = fonts.get(folder) ?? loadFonts(folder);
  fonts.set(folder, buffers);
  return buffers;
}

const fail = (message: string) => new DrawSourceError([{ code: "STATIC_EXPORT_FAILED", path: "/renderer", message }]);

function checkBitmap(image: NormalizedImage) {
  if (image.svg) return;
  if (image.mediaType === "image/webp") throw fail("WebP images require the Chromium renderer.");
  // The HTML validator checks the type signature. Reject incomplete streams
  // before resvg can silently omit an undecodable embedded image.
  const bytes = Buffer.from(image.dataUrl.split(",")[1], "base64");
  if (image.mediaType === "image/png") {
    if (bytes.length < 57 || bytes.toString("ascii", 12, 16) !== "IHDR" ||
        bytes.toString("ascii", bytes.length - 8, bytes.length - 4) !== "IEND")
      throw fail(`Incomplete PNG image: ${image.id}`);
    rasterDimensions(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  } else if (image.mediaType === "image/jpeg" && (bytes.length < 4 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9)) {
    throw fail(`Incomplete JPEG image: ${image.id}`);
  }
}

export async function staticExport(scene: ExcalidrawSceneObject, svg?: boolean) {
  const { elements, diagnostics } = normalizeScene(scene);
  if (diagnostics.length) throw new DrawSourceError(diagnostics.map(d => ({ ...d, severity: "error" })));
  // Supply fallback glyphs (arrows, comparison and currency signs) even
  // when a scene uses only the handwritten face.
  const families = new Set<string>();
  const ids = new Set(elements.map(element => element.id));
  for (const element of elements) {
    if (element.type === "text") {
      if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Emoji_Presentation}]/u.test(element.text))
        throw fail("CJK text and emoji require the Chromium renderer.");
      if (element.fontFamily === 1 || element.fontFamily === 5) families.add("Excalifont");
      families.add("Liberation");
      families.add("Cascadia");
    }
    if (element.type === "image") checkBitmap(element);
    if (element.type === "arrow" && element.linkedElements.some(id => !ids.has(id)))
      throw fail(`Missing target for arrow ${element.id}.`);
  }
  const background = resolveHtmlColor(String(scene.appState.viewBackgroundColor ?? "#ffffff"), "fill", "sketch", "paper");
  const page = paintStaticSvg(elements, background);
  rasterDimensions(page.width, page.height);
  await ensureResvgInitialized();
  const buffers = (await Promise.all([...families].map(fontBuffers))).flat();
  const renderer = new Resvg(page.svg, { font: { fontBuffers: buffers, defaultFontFamily: "Liberation Sans" } });
  try {
    if (renderer.imagesToResolve().length) throw fail("Unresolved image resources in the SVG.");
    rasterDimensions(renderer.width, renderer.height);
    const image = renderer.render();
    try {
      const png = Buffer.from(image.asPng());
      return {
        scene, png, svg: svg ? renderer.toString() : undefined, diagnostics,
        checks: { renderer: "resvg", officialRestore: false, elements: elements.length, pngBytes: png.length },
      };
    } finally {
      image.free();
    }
  } finally {
    renderer.free();
  }
}
