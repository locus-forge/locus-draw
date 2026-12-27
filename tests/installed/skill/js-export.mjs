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
  return readExport(dir);
}
async function readExport(dir) {
  const scene = JSON.parse(await readFile(join(dir, "scene.excalidraw")));
  const report = JSON.parse(await readFile(join(dir, "diagnostics.json")));
  const png = await readFile(join(dir, "scene.png"));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
  assert.equal(report.checks.pngBytes, png.length);
  assert.equal(report.checks.renderer, "chromium");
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

// Read the packaged example through grouped titles and bindings. Exported IDs can vary.
const delivery = await run("delivery-receipt", await readFile(new URL("delivery-receipt.mjs", example), "utf8"));
assert.deepEqual(delivery.diagnostics, []);
const deliveryCards = delivery.scene.elements.filter(e => e.type === "rectangle");
function cardFor(title) {
  const label = delivery.scene.elements.find(e => e.type === "text" && e.text === title);
  const card = deliveryCards.find(e => e.groupIds.some(id => label?.groupIds.includes(id)));
  assert.ok(card, `Missing grouped card: ${title}`);
  return card;
}
const scheduler = cardFor("Scheduler");
const dispatcher = cardFor("Dispatcher");
const gateway = cardFor("Gateway");
assert.ok(scheduler.y + scheduler.height < dispatcher.y);
assert.ok(dispatcher.y + dispatcher.height < gateway.y);
assert.ok(cardFor("Retry worker").x > dispatcher.x + dispatcher.width);
const handoffs = delivery.scene.elements.filter(e => e.type === "arrow" && e.endArrowhead);
for (const [from, to] of [
  ["Scheduler", "Dispatcher"], ["Dispatcher", "Gateway"], ["Retry worker", "Dispatcher"],
  ["Gateway", "Dispatcher"], ["Dispatcher", "Job ledger"],
]) {
  const start = cardFor(from).id;
  const end = cardFor(to).id;
  assert.ok(handoffs.some(e => e.startBinding?.elementId === start && e.endBinding?.elementId === end),
    `Missing handoff: ${from} → ${to}`);
}

const manual = await run("manual", `
import { Scene } from "@locus-forge/locus-draw";
const scene = new Scene();
const arrow = scene.arrow([[80, 70], [10, 70], [10, 15]], { roundness: null });
const label = "A long line with an explicit allocation";
scene.text(40, 20, label, { width: 50 }).id = "bounded";
scene.text(40, 200, label).id = "free";
scene.arrow([[80, 160], [10, 160], [10, 105]]).id = "rounded";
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
const rounded = manual.scene.elements.find(el => el.id === "rounded");
const bend = rounded.points.map(([x, y]) => [x + rounded.x, y + rounded.y]);
assert.deepEqual(bend[0], [80, 160]);
assert.deepEqual(bend.at(-1), [10, 105]);
assert.ok(bend.some(([x, y]) => x > 10 && x < 80 && y > 105 && y < 160));
assert.ok(bend.every(([x, y]) => x >= 10 && x <= 80 && y >= 105 && y <= 160));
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

// Execute the exercises exactly as shipped. No checkout files or catalog assets.
async function exerciseSource(page, heading) {
  const url = new URL("references/" + page, import.meta.resolve("@locus-forge/locus-draw/skill"));
  const guide = (await readFile(url, "utf8")).replaceAll("\r\n", "\n");
  const section = guide.split("## " + heading + "\n")[1]?.split("\n## ")[0];
  const code = section?.match(/^```js\n([\s\S]*?)\n```/m)?.[1];
  assert.ok(code, "Missing JavaScript in " + heading);
  return code;
}

const callout = await run("seat", await exerciseSource("diagrams-js/callouts.md", "Callouts and leader lines"));
assert.deepEqual(callout.diagnostics, []);
const seatElements = callout.scene.elements;
const seatLabel = seatElements.find(e => e.text === "A3");
const seat = seatElements.find(e => e.type === "rectangle" &&
  seatLabel.x >= e.x && seatLabel.x + seatLabel.width <= e.x + e.width &&
  seatLabel.y >= e.y && seatLabel.y + seatLabel.height <= e.y + e.height);
const dot = seatElements.find(e => e.type === "ellipse");
const leader = seatElements.find(e => e.type === "line");
const note = seatElements.find(e => e.text?.includes("no hold yet"));
assert.ok(!seatElements.some(e => e.type === "arrow"));
assert.equal(leader.startArrowhead, null);
assert.equal(leader.endArrowhead, null);
assert.deepEqual([leader.x, leader.y], [seat.x + seat.width, seat.y + seat.height / 2]);
assert.deepEqual([dot.x + dot.width / 2, dot.y + dot.height / 2], [leader.x, leader.y]);
const [dx, dy] = leader.points.at(-1);
assert.ok(leader.x + dx > leader.x && leader.x + dx < note.x);
assert.ok(leader.y + dy >= note.y && leader.y + dy <= note.y + note.height);

const exercise = await exerciseSource("diagrams-js/dependency-and-sequence.md", "One dependency, two calls");
const script = join(root, "reservation.mjs");
await writeFile(script, exercise);
const { version } = JSON.parse(await readFile(new URL(import.meta.resolve("@locus-forge/locus-draw/package.json")), "utf8"));

for (const [variant, inventory, action] of [
  ["base"],
  ["rename", "Seat Inventory"],
  ["cancel", "Inventory", "cancel"],
]) {
  const out = join(root, variant);
  const args = [inventory, action].filter(Boolean);
  execFileSync(process.execPath, [script, out, ...args], { stdio: "inherit" });
  const names = ["Client", "Reservation API", inventory ?? "Inventory"];
  for (const view of ["structure", "sequence"]) {
    const { scene, diagnostics } = await readExport(join(out, view));
    assert.deepEqual(diagnostics, [], variant + "/" + view);
    const { elements } = scene;
    const caption = elements.find(e => e.text?.startsWith("Locus Draw " + version + " · "));
    assert.ok(caption?.text.endsWith(" · " + view) && !caption.containerId);
    const frames = names.map(name => {
      const group = elements.find(e => e.text === name)?.groupIds[0];
      assert.ok(group, "Missing participant: " + name);
      return elements.find(e => e.type === "rectangle" && e.groupIds.includes(group));
    });
    const arrows = elements.filter(e => e.type === "arrow");
    assert.ok(arrows.every(e => e.endArrowhead === "arrow"));
    if (view === "structure") {
      assert.deepEqual(arrows.map(e => [e.startBinding.elementId, e.endBinding.elementId]),
        [[frames[0].id, frames[1].id], [frames[1].id, frames[2].id]]);
      continue;
    }
    const centers = frames.map(e => e.x + e.width / 2);
    const ending = action === "cancel"
      ? ["Cancel hold", "Cancelled", "Reservation cancelled"]
      : ["Confirm hold", "Confirmed", "Reservation number"];
    const labels = ["Reserve seat", "Hold seat", "Hold token", ...ending];
    const endpoints = [[0, 1], [1, 2], [2, 1], [1, 2], [2, 1], [1, 0]];
    arrows.sort((a, b) => a.y - b.y);
    assert.equal(arrows.length, labels.length);
    for (const [index, arrow] of arrows.entries()) {
      const [from, to] = endpoints[index];
      assert.equal(arrow.startBinding, null);
      assert.equal(arrow.endBinding, null);
      assert.equal(arrow.x, centers[from]);
      assert.equal(arrow.x + arrow.points.at(-1)[0], centers[to]);
      assert.equal(arrow.strokeStyle, from > to ? "dashed" : "solid");
      const label = elements.find(e => e.text === `${index + 1}. ${labels[index]}`);
      assert.ok(label && label.y > (arrows[index - 1]?.y ?? 0) && label.y < arrow.y, labels[index]);
    }
  }
}
console.log("Installed JS export passed: source move, delivery path and return, manual points, width diagnostic, PNG, SVG reuse, pure-Node HTML, resvg, callout and reservation views.");
