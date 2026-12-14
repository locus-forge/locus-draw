import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { resolveBuildStyle } from "@locus-forge/locus-draw/settings";

assert.equal(await resolveBuildStyle("handwritten"), "handwritten");

// Run this probe from a clean consumer of the archive, with CHROMIUM_PATH set.
const example = new URL("assets/common-cases/review-build.mjs", import.meta.resolve("@locus-forge/locus-draw/skill"));
const source = await readFile(example, "utf8");
const root = "js-export-evidence";
await mkdir(root);
async function run(name, module) {
  const script = join(root, name + ".mjs");
  const dir = join(root, name);
  await writeFile(script, module);
  execFileSync(process.execPath, [script, dir], { stdio: "inherit" });
  const scene = JSON.parse(await readFile(join(dir, "scene.excalidraw")));
  const report = JSON.parse(await readFile(join(dir, "diagnostics.json")));
  const png = await readFile(join(dir, "scene.png"));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
  assert.equal(report.checks.pngBytes, png.length);
  assert.equal(report.checks.officialRestore, true);
  assert.equal(report.checks.rendererVersion, "0.18.1");
  return { scene, diagnostics: report.diagnostics };
}
function route(scene) {
  const arrow = scene.elements.find(el => el.type === "arrow");
  assert.deepEqual([arrow.startBinding.elementId, arrow.endBinding.elementId], ["review", "build"]);
  for (const id of ["review", "build"]) {
    assert.deepEqual(scene.elements.find(el => el.id === id).boundElements, [{ id: arrow.id, type: "arrow" }]);
  }
  assert.equal(arrow.endArrowhead, "arrow");
  assert.deepEqual(arrow.points[0], [0, 0]);
  return arrow.points.map(([x, y]) => [x + arrow.x, y + arrow.y]);
}
const first = await run("review-build", source);
await assert.rejects(access(join(root, "review-build", "scene.svg")), { code: "ENOENT" });
assert.deepEqual(first.diagnostics, []);
const original = route(first.scene);
assert.deepEqual(original[0], [1285.5, 384]);
assert.deepEqual(original.at(-1), [1243, 566]);
const moved = await run("moved", source.replace("1034, 566", "1500, 625"));
const updated = route(moved.scene);
assert.deepEqual(updated[0], original[0]);
assert.deepEqual(updated.at(-1), [1709, 625]);
assert.notDeepEqual(original.slice(1, -1), updated.slice(1, -1));

const manual = await run("manual", `
import { Scene } from "@locus-forge/locus-draw";
const scene = new Scene();
const arrow = scene.arrow([[80, 70], [10, 70], [10, 15]]);
const label = "A long line with an explicit allocation";
scene.text(40, 20, label, { width: 50 }).id = "bounded";
scene.text(40, 200, label).id = "free";
const exporting = scene.export(process.argv[2]);
arrow.x += 100;
arrow.points[1][1] += 30;
scene.elements[1].text = "Changed";
process.chdir("js-export-evidence");
await exporting;`);
const arrow = manual.scene.elements[0];
assert.deepEqual(arrow.points.map(([x, y]) => [x + arrow.x, y + arrow.y]), [[80, 70], [10, 70], [10, 15]]);
assert.equal(arrow.startBinding, null);
assert.equal(arrow.endBinding, null);
assert.equal(manual.diagnostics.length, 1);
const [warning] = manual.diagnostics;
assert.deepEqual([warning.code, warning.elementId, warning.path], ["TEXT_WIDTH_OVERFLOW", "bounded", "/elements/1/width"]);
assert.match(warning.message, /\(40, 20\).*needs \d+ px.*allocated 50 px/);
assert.ok(manual.scene.elements.find(el => el.id === "bounded").text.includes("\n"));
const duplicate = join(root, "duplicate.mjs");
await writeFile(duplicate, `
import assert from "node:assert/strict";
import { Scene } from "@locus-forge/locus-draw";
const scene = new Scene();
scene.rect(0, 0, 20, 20).id = "task";
scene.rect(40, 0, 20, 20).id = "task";
await assert.rejects(scene.export(process.argv[2]), error =>
  error.diagnostics?.some(issue => issue.code === "JS_RESTORE_CHANGED" && issue.path === "/elements/1"));`);
const refused = join(root, "duplicate");
execFileSync(process.execPath, [duplicate, refused], { stdio: "inherit" });
await assert.rejects(access(refused), { code: "ENOENT" });

const svgExample = new URL("assets/examples/svg-reuse/", import.meta.resolve("@locus-forge/locus-draw/skill"));
const svgOutput = join(root, "svg-reuse");
execFileSync(process.execPath, [
  fileURLToPath(new URL("reuse.mjs", svgExample)),
  fileURLToPath(new URL("fragment.svg", svgExample)),
  svgOutput,
], { stdio: "inherit" });
const reused = JSON.parse(await readFile(join(svgOutput, "scene.excalidraw"), "utf8"));
const placements = reused.elements.filter(element => element.type === "image");
assert.equal(placements.length, 2);
assert.equal(placements[0].fileId, placements[1].fileId);
assert.equal(reused.files[placements[0].fileId].mimeType, "image/svg+xml");
const svg = await readFile(join(svgOutput, "scene.svg"), "utf8");
assert.match(svg, /^<svg\b[^>]*viewBox="0 0 [1-9]\d* [1-9]\d*"/);
assert.match(svg, /Request flow reused in two places/);
assert.match(svg, /data:image\/svg\+xml;base64,/);

const { Scene } = await import("@locus-forge/locus-draw");
const { toHtmlDocument } = await import("@locus-forge/locus-draw/html");
const htmlScene = new Scene({ target: "t3-html", seed: 11 });
const htmlShape = htmlScene.ellipse(0, 0, 120, 48);
htmlScene.group([htmlShape]).withBindingTarget(htmlShape).withSemanticId({ kind: "node", id: "entry", title: "Entry" });
const t3Html = toHtmlDocument(htmlScene.renderHtml({ title: "Installed HTML check" }).artifact, { target: "t3" });
assert.match(t3Html, /<svg\b[^>]*class="ld-svg"/);
assert.match(t3Html, /<ellipse[^>]*data-locus-hit="node:entry"/);
assert.ok(!t3Html.includes("No additional details available."));
await htmlScene.writeHtml(join(root, "installed-html.html"), { target: "t3" });
assert.ok((await readFile(join(root, "installed-html.html"), "utf8")).includes("<svg"));

console.log("Installed JS export passed: source move, manual points, width diagnostic, PNG, SVG reuse and pure-Node HTML.");

// Exercise the archive's own WASM and fonts, even on a CI runner with Chrome.
const staticScene = new Scene({ seed: 1 });
staticScene.text(0, 0, "Reservation — Бронирование", { family: 5 });
const staticPath = join(root, "static");
await staticScene.export(staticPath, { renderer: "resvg", svg: true });
const staticChecks = JSON.parse(await readFile(join(staticPath, "diagnostics.json"))).checks;
assert.equal(staticChecks.officialRestore, false);
assert.equal(staticChecks.renderer, "resvg");
const staticPng = await readFile(join(staticPath, "scene.png"));
assert.deepEqual([...staticPng.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
assert.equal(staticPng.length, staticChecks.pngBytes);
assert.match(await readFile(join(staticPath, "scene.svg"), "utf8"), /<path /);
assert.equal(JSON.parse(await readFile(join(staticPath, "scene.excalidraw"))).elements[0].text, "Reservation — Бронирование");
