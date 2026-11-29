import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startExportClient } from "../../src/standalone/node/clientServer.js";

describe("prebuilt export page server", () => {
  let base: string, page: string;
  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "draw-client-test-"));
    page = join(base, "page");
    await mkdir(join(page, "layout-runtime"), { recursive: true });
    await writeFile(join(page, "draw-client.json"), JSON.stringify({ entry: "client.html", excalidraw: "0.18.1" }));
    await writeFile(join(page, "client.html"), "<!doctype html><title>page</title>");
    await writeFile(join(page, "layout-runtime/libavoid.wasm"), new Uint8Array([0, 97, 115, 109]));
    await writeFile(join(page, "notes.unknown"), "not a page file");
    await writeFile(join(base, "secret.js"), "outside the page");
    await symlink(join(base, "secret.js"), join(page, "linked.js"));
    await symlink(join(page, "client.html"), join(page, "alias.html"));
  });
  afterEach(() => rm(base, { recursive: true, force: true }));

  it("serves the page and its WASM on loopback only", async () => {
    const client = await startExportClient(page);
    try {
      expect(client.url).toBe(`${client.origin}/client.html`);
      expect(new URL(client.origin).hostname).toBe("127.0.0.1");
      const html = await fetch(client.url);
      expect(html.status).toBe(200);
      expect(html.headers.get("content-type")).toBe("text/html; charset=utf-8");
      const wasm = await fetch(`${client.origin}/layout-runtime/libavoid.wasm`);
      expect(wasm.headers.get("content-type")).toBe("application/wasm");
      expect(new Uint8Array(await wasm.arrayBuffer())).toEqual(new Uint8Array([0, 97, 115, 109]));
    } finally {
      await client.close();
    }
  });

  it("refuses files outside the page, unknown types and missing files", async () => {
    const client = await startExportClient(page);
    try {
      for (const path of ["/..%2Fsecret.js", "/%2e%2e/secret.js", "/linked.js", "/notes.unknown", "/missing.js", "/%E0%A4%A"])
        expect((await fetch(`${client.origin}${path}`)).status, path).toBe(404);
      expect((await fetch(client.url, { method: "POST" })).status).toBe(404);
      // A link that stays inside the page is still an ordinary page file.
      expect((await fetch(`${client.origin}/alias.html`)).status).toBe(200);
    } finally {
      await client.close();
    }
  });

  it("names a missing or mismatched page before any browser starts", async () => {
    await expect(startExportClient(join(base, "absent"))).rejects.toMatchObject({
      diagnostics: [{ code: "CLIENT_MISSING", path: "/renderer" }],
    });
    await writeFile(join(page, "draw-client.json"), JSON.stringify({ entry: "client.html", excalidraw: "0.17.6" }));
    await expect(startExportClient(page)).rejects.toMatchObject({
      diagnostics: [{ code: "RENDERER_VERSION", path: "/renderer" }],
    });
  });
});
