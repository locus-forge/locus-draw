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
    await mkdir(join(page, "fonts"), { recursive: true });
    await writeFile(join(page, "draw-client.json"), JSON.stringify({ entry: "client.html", excalidraw: "0.18.1" }));
    await writeFile(join(page, "client.html"), "<!doctype html><title>page</title>");
    await writeFile(join(page, "fonts/face.woff2"), new Uint8Array([119, 79, 70, 50]));
    await writeFile(join(page, "notes.unknown"), "not a page file");
    await writeFile(join(base, "secret.js"), "outside the page");
    await symlink(join(base, "secret.js"), join(page, "linked.js"));
    await symlink(join(page, "client.html"), join(page, "alias.html"));
  });
  afterEach(() => rm(base, { recursive: true, force: true }));

  it("serves the page and its fonts on loopback only", async () => {
    const client = await startExportClient(page);
    try {
      expect(client.url).toBe(`${client.origin}/client.html`);
      expect(new URL(client.origin).hostname).toBe("127.0.0.1");
      const html = await fetch(client.url);
      expect(html.status).toBe(200);
      expect(html.headers.get("content-type")).toBe("text/html; charset=utf-8");
      const font = await fetch(`${client.origin}/fonts/face.woff2`);
      expect(font.headers.get("content-type")).toBe("font/woff2");
      expect(new Uint8Array(await font.arrayBuffer())).toEqual(new Uint8Array([119, 79, 70, 50]));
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
