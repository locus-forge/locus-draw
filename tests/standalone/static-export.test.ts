import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PNG } from "pngjs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { BrowserLaunchError, browserCandidates } from "../../src/standalone/node/browsers.js";
import { exportWithChromium } from "../../src/standalone/node/exportSession.js";

vi.mock(import("../../src/standalone/node/browsers.js"), async original => {
  const browsers = await original();
  return { ...browsers, browserCandidates: vi.fn(browsers.browserCandidates) };
});
vi.mock(import("../../src/standalone/node/exportSession.js"), async original => ({
  ...await original(), exportWithChromium: vi.fn((await original()).exportWithChromium),
}));

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "draw-static-"));
  vi.stubEnv("CHROMIUM_PATH", undefined);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  await rm(root, { force: true, recursive: true });
});
const report = async (name: string) => JSON.parse(await readFile(join(root, name, "diagnostics.json"), "utf8"));
const render = (scene: Scene, name: string) => scene.export(join(root, name), { renderer: "resvg", svg: true });

it("renders concurrent browserless PNG and outlined SVG exports with embedded Latin and Cyrillic fonts and concrete colors", async () => {
  const s = new Scene({ seed: 1 });
  s.rect(0, 0, 220, 110, { roughness: 0, backgroundColor: "#fb923c" });
  [2, 3, 5].forEach((family, i) => s.text(12, 5 + i * 30, "ЖёЩя ABC", { family, size: 18, color: "#000000" }));
  const before = s.toJson();
  vi.stubEnv("CHROMIUM_PATH", join(root, "broken"));
  await Promise.all([render(s, "a"), render(s, "b")]);
  expect(exportWithChromium).not.toHaveBeenCalled();
  expect(browserCandidates).not.toHaveBeenCalled();
  expect(s.toJson()).toEqual(before);
  const a = await readFile(join(root, "a/scene.png"));
  const { data, width } = PNG.sync.read(a);
  const pixel = (x: number, y: number) => [...data.subarray((y * width + x) * 4, (y * width + x + 1) * 4)];
  expect(pixel(200, 70)).toEqual([251,146,60,255]);
  for (const top of [29,59,89]) {
    let ink = 0;
    for (let y = top; y < top + 25; y++) for (let x = 35; x < 80; x++) if (pixel(x,y)[0] < 100) ink++;
    expect(ink).toBeGreaterThan(30);
  }
  const svg = await readFile(join(root, "b/scene.svg"), "utf8");
  expect(svg).toContain("<path");
  expect(svg).not.toMatch(/var\(|light-dark|color-mix|<text/);
  expect((await report("a")).checks).toMatchObject({ renderer: "resvg", officialRestore: false, pngBytes: a.length });
  expect(JSON.parse(await readFile(join(root, "a/scene.excalidraw"), "utf8"))).toMatchObject(JSON.parse(before));
});

it("keeps an upward return inside its lane with the head at the upper left in SVG, HTML and PNG", async () => {
  const scene = new Scene({ target: "t3-html" });
  scene.arrow([[100, 290], [136, 290], [136, 30], [100, 30]], { color: "#000000" });
  await render(scene, "return");
  const svg = await readFile(join(root, "return/scene.svg"), "utf8");
  const html = scene.renderHtml({ theme: "editorial", autoBindings: false }).artifact.pages[0].svg;
  for (const output of [svg, html]) {
    const [shaft, head] = [...output.matchAll(/<path [^>]*\bd="([^"]+)"[^>]*>/g)]
      .filter(([tag]) => tag.includes('fill="none"'))
      .map(([, path]) => [...path.matchAll(/[ML] *([\d.]+) ([\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]));
    expect(shaft[0]).toEqual([100, 290]);
    expect(shaft.at(-1)).toEqual([100, 30]);
    expect(shaft.some(([x, y]) => x === 136 && y > 30 && y < 290)).toBe(true);
    expect(head[1]).toEqual([100, 30]);
    expect(head[0][0]).toBeGreaterThan(100);
    expect(head[2][0]).toBeGreaterThan(100);
    expect(head[0][1]).toBeLessThan(30);
    expect(head[2][1]).toBeGreaterThan(30);
  }

  const { data, width } = PNG.sync.read(await readFile(join(root, "return/scene.png")));
  const [, left, top] = /viewBox="([^ ]+) ([^ ]+)/.exec(svg)!.map(Number);
  const inkAt = (x: number, y: number) =>
    data[4 * (Math.floor(y - top) * width + Math.floor(x - left))] < 128;
  expect(inkAt(136, 160)).toBe(true);
  expect(inkAt(136, 290)).toBe(false);
  expect(inkAt(136, 30)).toBe(false);
  expect(inkAt(107, 27)).toBe(true);
  expect(inkAt(107, 287)).toBe(false);
});

it("keeps validated embedded images visible and rejects missing files", async () => {
  const s = new Scene();
  const file = join(root, "box.svg");
  await writeFile(file, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#ff0088"/></svg>');
  const image = s.embedSvg(file, 20, 20, 50, 50);
  await render(s, "image");
  const { data, width } = PNG.sync.read(await readFile(join(root, "image/scene.png")));
  const pos = (40 * width + 40) * 4;
  expect([...data.slice(pos, pos+4)]).toEqual([255,0,136,255]);
  delete s.files[String(image.fileId)];
  await expect(render(s, "missing")).rejects.toThrow(/matching file/);
});

it.each(["crowfoot_one", "crowfoot_many", "diamond", "diamond_outline", "triangle_outline"])(
  "preserves %s in both connector directions", async kind => {
    const scene = new Scene({ seed: 12 });
    const edge = scene.arrow([[0,0],[200,0]], { roughness: 0 });
    edge.startArrowhead = edge.endArrowhead = kind;
    await render(scene, "marked");
    edge.startArrowhead = edge.endArrowhead = null;
    await render(scene, "plain");
    const paths = async (name: string) =>
      (await readFile(join(root, name, "scene.svg"), "utf8")).split("<path ").length;
    expect(await paths("marked")).toBe(await paths("plain") + 2);
  });

it("does not publish incomplete scenes, unsupported arrowheads or excessive rasters", async () => {
  const scene = new Scene();
  const edge = scene.arrow([[0,0],[100,0]]);
  edge.endArrowhead = "unrecognized";
  await expect(render(scene, "invalid")).rejects.toThrow(/Unsupported arrowhead/);
  edge.endArrowhead = "arrow";
  scene.rect(0, 0, 9000, 20);
  await expect(render(scene, "invalid")).rejects.toMatchObject({ code: "RASTER_LIMIT" });
  await expect(access(join(root, "invalid"))).rejects.toMatchObject({ code: "ENOENT" });
});

it("selects resvg only for auto with no browser or a failed automatic launch", async () => {
  const s = new Scene();
  s.text(0,0,"Example");
  vi.mocked(browserCandidates).mockResolvedValueOnce([]);
  await s.export(join(root,"absent"));
  expect((await report("absent")).checks.renderer).toBe("resvg");
  vi.mocked(exportWithChromium).mockRejectedValueOnce(new BrowserLaunchError("cannot start"));
  await s.export(join(root,"fallback"));
  expect((await report("fallback")).diagnostics[0].code).toBe("BROWSER_FALLBACK_TO_RESVG");
  vi.mocked(exportWithChromium).mockRejectedValueOnce(new Error("restore failed"));
  await expect(s.export(join(root,"refuse"))).rejects.toThrow("restore failed");
  vi.mocked(browserCandidates).mockResolvedValueOnce([]);
  await expect(s.export(join(root,"forced"), { renderer: "chromium" })).rejects.toThrow(/No compatible/);
  await expect(s.export(join(root,"explicit"), { chromiumPath: join(root,"missing") })).rejects.toThrow(/unavailable/);
});

it("keeps arrow and comparison signs in a scene with only the default font", async () => {
  for (const [i, glyph] of ["→", "≠", "≤"].entries()) {
    const scene = new Scene();
    scene.text(0, 0, glyph, { size: 32 });
    await render(scene, String(i));
    const png = PNG.sync.read(await readFile(join(root, String(i), "scene.png")));
    expect(png.data.some(channel => channel < 100)).toBe(true);
  }
});

it("refuses text outside the static font set and truncated bitmaps", async () => {
  const scene = new Scene();
  scene.text(0, 0, "中文");
  await expect(render(scene, "glyph")).rejects.toThrow(/Chromium/);
  const broken = new Scene();
  const bitmap = join(root, "incomplete.png");
  await writeFile(bitmap, Buffer.from("89504e470d0a1a0a", "hex"));
  broken.embedImage(bitmap, 0, 0, 100, 100);
  await expect(render(broken, "broken")).rejects.toThrow(/Incomplete PNG/);
});

it("preserves a blank line between handwritten labels", async () => {
  async function lastInkRow(text: string, name: string) {
    const scene = new Scene();
    scene.text(0, 0, text, { family: 5, size: 30, lineHeight: 1.2 });
    await render(scene, name);
    const { data, width } = PNG.sync.read(await readFile(join(root, name, "scene.png")));
    return Math.floor(data.findLastIndex(channel => channel < 100) / (4 * width));
  }
  const adjacent = await lastInkRow("1\n2", "adjacent");
  const spaced = await lastInkRow("1\n\n2", "spaced");
  expect(spaced - adjacent).toBe(36);
});

it("shares resvg wasm initialization across duplicate module instances in the same process", async () => {
  const moduleHref = new URL("../../src/standalone/node/staticExport.ts", import.meta.url).href;
  const [first, second] = await Promise.all([
    import(`${moduleHref}?reimport=1`) as Promise<{ staticExport: typeof import("../../src/standalone/node/staticExport.js").staticExport }>,
    import(`${moduleHref}?reimport=2`) as Promise<{ staticExport: typeof import("../../src/standalone/node/staticExport.js").staticExport }>,
  ]);
  expect(first.staticExport).not.toBe(second.staticExport);
  const scene = new Scene({ seed: 7 });
  scene.rect(0, 0, 120, 60, { backgroundColor: "#e2e8f0" });
  const [a, b] = await Promise.all([
    first.staticExport(scene.toObject()),
    second.staticExport(scene.toObject()),
  ]);
  expect(a.png.length).toBeGreaterThan(0);
  expect(b.png.length).toBeGreaterThan(0);
});
