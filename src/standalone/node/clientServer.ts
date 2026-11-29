import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { packageRoot } from "../../package/paths.js";
import { DrawSourceError } from "../../source/index.js";

/** Written by scripts/build-standalone-client.mjs during `npm run build`. */
export const CLIENT_ROOT = join(packageRoot(import.meta.url), "dist", "standalone-client");
export const CLIENT_EXCALIDRAW_VERSION = "0.18.1";

const CONTENT_TYPES: Readonly<Partial<Record<string, string>>> = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
});
const fail = (code: string, message: string) => new DrawSourceError([{ code, path: "/renderer", message }]);

async function readManifest(root: string): Promise<{ entry: string }> {
  let manifest: unknown;
  try {
    manifest = JSON.parse(await readFile(join(root, "draw-client.json"), "utf8"));
  } catch {
    throw fail("CLIENT_MISSING", "The prebuilt export page is missing. Build the package with npm run build.");
  }
  if (!manifest || typeof manifest !== "object" || !("excalidraw" in manifest) || manifest.excalidraw !== CLIENT_EXCALIDRAW_VERSION)
    throw fail("RENDERER_VERSION", `Official conversion requires Excalidraw ${CLIENT_EXCALIDRAW_VERSION}.`);
  if (!("entry" in manifest) || typeof manifest.entry !== "string" || !CONTENT_TYPES[extname(manifest.entry)])
    throw fail("CLIENT_MISSING", "The prebuilt export page has no entry.");
  return { entry: manifest.entry };
}

/**
 * Serve the prebuilt export page on loopback. Only files whose real path lies
 * under `root` and whose type is known are readable; everything else is 404.
 */
export async function startExportClient(root = CLIENT_ROOT) {
  const manifest = await readManifest(resolve(root));
  const base = (await realpath(root)) + sep;
  const server = createServer(async (request, response) => {
    let file: string;
    try {
      file = resolve(base, `.${decodeURIComponent(new URL(request.url ?? "", "http://127.0.0.1").pathname)}`);
    } catch {
      return void response.writeHead(404).end();
    }
    const type = file.startsWith(base) ? CONTENT_TYPES[extname(file)] : undefined;
    if (request.method !== "GET" || !type) return void response.writeHead(404).end();
    try {
      // A link inside the page may point anywhere; check where it really leads.
      if (!(await realpath(file)).startsWith(base)) return void response.writeHead(404).end();
      const body = await readFile(file);
      response.writeHead(200, { "Content-Type": type, "Content-Length": body.length }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolveListen);
  });
  const address = server.address();
  if (address === null || typeof address === "string")
    throw fail("CLIENT_MISSING", "The prebuilt export page has no loopback address.");
  const origin = `http://127.0.0.1:${address.port}`;
  return {
    origin,
    url: `${origin}/${manifest.entry}`,
    close: () => new Promise<void>((resolveClose) => {
      server.closeAllConnections();
      server.close(() => resolveClose());
    }),
  };
}
