import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { resolveBuildStyle } from "@locus-forge/locus-draw/settings";

assert.equal(await resolveBuildStyle("handwritten"), "handwritten");

// The archive includes the public graph-layout API, but the image renderer runs without the layout peers.
const packageUrl = new URL(import.meta.resolve("@locus-forge/locus-draw/package.json"));
const client = new URL("dist/standalone-client/", packageUrl);
const clientFiles = await readdir(client, { recursive: true });
assert.deepEqual(clientFiles.filter(file => /layout-runtime|libavoid|graphviz|\.wasm$/i.test(file)), []);
for (const file of clientFiles.filter(file => file.endsWith(".js"))) {
  const bundle = await readFile(join(fileURLToPath(client), file), "utf8");
  assert.doesNotMatch(bundle, /__drawBuild|layout-runtime|libavoid|wasm-graphviz/, file);
}
const notices = await readFile(new URL("THIRD_PARTY_NOTICES.md", client), "utf8");
assert.match(notices, /Excalidraw/);
assert.match(notices, /HarfBuzz/);
assert.doesNotMatch(notices, /@hpcc-js\/wasm-graphviz|libavoid-js/);
const nodeFiles = await readdir(new URL("dist/standalone/node/", packageUrl));
assert.deepEqual(nodeFiles.filter(file => /^build\./.test(file)), []);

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
async function readExport(dir, renderer = "chromium") {
  const scene = JSON.parse(await readFile(join(dir, "scene.excalidraw")));
  const report = JSON.parse(await readFile(join(dir, "diagnostics.json")));
  const png = await readFile(join(dir, "scene.png"));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
  assert.equal(report.checks.pngBytes, png.length);
  assert.equal(report.checks.renderer, renderer);
  assert.equal(report.checks.officialRestore, renderer === "chromium");
  if (renderer === "chromium") assert.equal(report.checks.rendererVersion, "0.18.1");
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

const recordedSource = await readFile(new URL("recorded-workflow-route.mjs", example), "utf8");
const recordedNext = await run("recorded-workflow-next", recordedSource);
assert.deepEqual(recordedNext.diagnostics, []);
const nextTexts = recordedNext.scene.elements.filter(e => e.type === "text").map(e => e.text);
assert.ok(nextTexts.some(t => t.includes("Status: Done (2 visits)")));
assert.ok(nextTexts.some(t => t.includes("Status: Next")));
assert.ok(!nextTexts.some(t => t.includes("Status: In progress")));
assert.equal(recordedNext.scene.elements.filter(e => e.type === "arrow").length, 6);
const recordedStartedDir = join(root, "recorded-workflow-started");
execFileSync(process.execPath, [
  fileURLToPath(new URL("recorded-workflow-route.mjs", example)),
  "--snapshot",
  "startedReview",
  recordedStartedDir,
], { stdio: "inherit" });
const recordedStarted = await readExport(recordedStartedDir);
assert.deepEqual(recordedStarted.diagnostics, []);
assert.ok(recordedStarted.scene.elements.some(e => e.type === "text" && e.text.includes("Status: In progress")));

const groupedSource = await readFile(new URL("grouped-sum-trace.mjs", example), "utf8");
const groupedDefault = await run("grouped-sum-trace", groupedSource);
assert.deepEqual(groupedDefault.diagnostics, []);
await access(join(root, "grouped-sum-trace", "scene.svg"));
assert.ok(groupedDefault.scene.elements.some(e => e.type === "text" && e.text === "90 + 60"));
assert.ok(groupedDefault.scene.elements.some(e => e.type === "text" && e.text === "150"));
const groupedChangedDir = join(root, "grouped-sum-changed");
execFileSync(process.execPath, [
  fileURLToPath(new URL("grouped-sum-trace.mjs", example)),
  "--variant",
  "changedKey",
  groupedChangedDir,
], { stdio: "inherit" });
const groupedChanged = await readExport(groupedChangedDir);
assert.deepEqual(groupedChanged.diagnostics, []);
assert.ok(groupedChanged.scene.elements.some(e => e.type === "text" && e.text === "120 + 60"));
assert.ok(groupedChanged.scene.elements.some(e => e.type === "text" && e.text === "180"));

const overlapSource = await readFile(new URL("countable-set-overlap.mjs", example), "utf8");
const overlapDefault = await run("countable-set-overlap", overlapSource);
assert.deepEqual(overlapDefault.diagnostics, []);
await access(join(root, "countable-set-overlap", "scene.svg"));
assert.ok(overlapDefault.scene.elements.some(e => e.type === "text" && e.text === "90%"));
assert.ok(overlapDefault.scene.elements.some(e => e.type === "text" && e.text === "75%"));
const overlapUnknownDir = join(root, "countable-set-unknown");
execFileSync(process.execPath, [
  fileURLToPath(new URL("countable-set-overlap.mjs", example)),
  "--variant",
  "missingDenominator",
  overlapUnknownDir,
], { stdio: "inherit" });
const overlapUnknown = await readExport(overlapUnknownDir);
assert.deepEqual(overlapUnknown.diagnostics, []);
assert.ok(overlapUnknown.scene.elements.some(e => e.type === "text" && e.text === "Unknown"));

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

// Rebuild from only the four sources a reader gets from the catalog.
const composition = new URL("assets/examples/composition/", import.meta.resolve("@locus-forge/locus-draw/skill"));
const booking = join(root, "booking");
await mkdir(booking);
for (const file of ["compose.mjs", "folders.mjs", "seat.mjs", "settings.mjs"]) {
  await writeFile(join(booking, file), await readFile(new URL(file, composition)));
}
async function walkthrough(name, minutes) {
  execFileSync(process.execPath, ["compose.mjs", name], { cwd: booking, stdio: "inherit" });
  const { scene, diagnostics } = await readExport(join(booking, name));
  assert.deepEqual(diagnostics, []);
  const labels = scene.elements.map(e => e.text);
  assert.ok(labels.includes(`holdMinutes = ${minutes}`));
  assert.ok(labels.includes(`Hold for ${minutes} min`));
  const arrows = scene.elements.filter(e => e.type === "arrow");
  assert.equal(arrows.length, 6);
  for (const arrow of arrows) {
    for (const binding of [arrow.startBinding, arrow.endBinding]) {
      const target = scene.elements.find(e => e.id === binding.elementId);
      assert.ok(target.boundElements.some(ref => ref.id === arrow.id));
    }
  }
}
await walkthrough("original", 10);
await writeFile(join(booking, "settings.mjs"), "export const holdMinutes = 15;\n");
await walkthrough("changed", 15);
await assert.rejects(access(join(booking, "out")), { code: "ENOENT" });

const svgExample = new URL("assets/examples/svg-reuse/", import.meta.resolve("@locus-forge/locus-draw/skill"));
const fragmentOutput = join(root, "svg-fragment");
execFileSync(process.execPath, [
  fileURLToPath(new URL("fragment.mjs", svgExample)), fragmentOutput,
], { stdio: "inherit" });
const fragment = await readExport(fragmentOutput, "resvg");
assert.deepEqual(fragment.diagnostics, []);
assert.deepEqual(fragment.scene.elements.filter(e => e.type === "text").map(e => e.text), ["Client", "API", "Request"]);
const request = fragment.scene.elements.find(e => e.type === "arrow");
assert.ok(request.points.at(-1)[0] > request.points[0][0]);
const svgOutput = join(root, "svg-reuse");
execFileSync(process.execPath, [
  fileURLToPath(new URL("reuse.mjs", svgExample)),
  join(fragmentOutput, "scene.svg"),
  svgOutput,
], { stdio: "inherit" });
const { scene: reused } = await readExport(svgOutput);
const placements = reused.elements.filter(element => element.type === "image");
assert.equal(placements.length, 2);
assert.equal(placements[0].fileId, placements[1].fileId);
assert.ok(placements[1].x > placements[0].x + placements[0].width);
const fragmentSvg = await readFile(join(fragmentOutput, "scene.svg"), "utf8");
function svgDimensions(image) {
  const bounds = image.match(/^<svg\b[^>]*viewBox="-?\d+(?:\.\d+)? -?\d+(?:\.\d+)? (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  assert.ok(bounds && Number(bounds[1]) > 0 && Number(bounds[2]) > 0, "Expected positive SVG dimensions.");
  return [Number(bounds[1]), Number(bounds[2])];
}
const [width, height] = svgDimensions(fragmentSvg);
for (const placement of placements) {
  assert.equal(placement.width, width * 1.5);
  assert.equal(placement.height, height * 1.5);
}
assert.equal(reused.files[placements[0].fileId].mimeType, "image/svg+xml");
const svg = await readFile(join(svgOutput, "scene.svg"), "utf8");
const [sheetWidth, sheetHeight] = svgDimensions(svg);
assert.ok(sheetWidth >= 2 * placements[0].width && sheetHeight >= placements[0].height);
assert.match(svg, /Request flow reused in two places/);
assert.match(svg, /data:image\/svg\+xml;base64,/);

const { Scene } = await import("@locus-forge/locus-draw");
const {
  compileSvgHtmlArtifact,
  toHtmlDocument,
  toHtmlFragment,
  assertSafeRenderedSvg,
  renderSafeCommonMark,
} = await import("@locus-forge/locus-draw/html");
assert.equal(typeof compileSvgHtmlArtifact, "function");
assert.equal(typeof assertSafeRenderedSvg, "function");
assert.equal(typeof renderSafeCommonMark, "function");
assert.equal(renderSafeCommonMark("**Safe**"), "<p><strong>Safe</strong></p>");
assert.throws(() => assertSafeRenderedSvg("<svg><script>alert(1)</script></svg>"));
const externalCompiled = compileSvgHtmlArtifact({
  id: "ext-check",
  title: "External SVG check",
  pages: [
    {
      id: "page-1",
      svg: '<svg viewBox="0 0 120 60"><g data-locus-object="node:api"><rect x="10" y="10" width="100" height="40"/></g></svg>',
      viewBox: [0, 0, 120, 60],
      bindings: [
        {
          target: { kind: "node", id: "api" },
          title: "API",
          hit: { kind: "boxes", boxes: [[10, 10, 100, 40]] },
        },
      ],
      details: [
        {
          target: { kind: "node", id: "api" },
          summary: "Public entrypoint",
          details: "Handles **HTTPS** traffic.",
          detailsFormat: "commonmark-v1",
          sources: ["src/api.ts"],
        },
      ],
    },
  ],
});
assert.deepEqual(externalCompiled.diagnostics, []);
assert.match(externalCompiled.artifact.pages[0].objects["node:api"].detailsHtml ?? "", /<strong>HTTPS<\/strong>/);
const externalHtml = toHtmlFragment(externalCompiled.artifact, { instanceId: "ext-installed" });
assert.match(externalHtml, /data-locus-hit="node:api"/);
const externalDataMatch = externalHtml.match(/<script type="application\/json" class="ld-data">([\s\S]*?)<\/script>/);
assert.ok(externalDataMatch, "expected ld-data payload in packaged HTML fragment");
const externalData = JSON.parse(externalDataMatch[1]);
assert.match(externalData.objects["node:api"].detailsHtml, /<strong>HTTPS<\/strong>/);
const reuseScene = new Scene({ target: "t3-html" });
for (const { x, y, width, height } of placements) {
  reuseScene.embedSvg(fileURLToPath(new URL("fragment.svg", svgExample)), x, y, width, height);
}
const htmlReuse = reuseScene.renderHtml();
assert.deepEqual(htmlReuse.diagnostics, []);
assert.equal(htmlReuse.artifact.pages[0].svg.match(/<image\b/g)?.length, 2);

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
const fontSample = "Latin and Cyrillic — ЖёЩя";
staticScene.text(0, 0, fontSample, { family: 5 });
const staticPath = join(root, "static");
await staticScene.export(staticPath, { renderer: "resvg", svg: true });
const staticChecks = JSON.parse(await readFile(join(staticPath, "diagnostics.json"))).checks;
assert.equal(staticChecks.officialRestore, false);
assert.equal(staticChecks.renderer, "resvg");
const staticPng = await readFile(join(staticPath, "scene.png"));
assert.deepEqual([...staticPng.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
assert.equal(staticPng.length, staticChecks.pngBytes);
assert.match(await readFile(join(staticPath, "scene.svg"), "utf8"), /<path /);
assert.equal(JSON.parse(await readFile(join(staticPath, "scene.excalidraw"))).elements[0].text, fontSample);

// Execute the exercises exactly as shipped. No checkout files or catalog assets.
async function exerciseSource(page, heading) {
  const url = new URL("references/" + page, import.meta.resolve("@locus-forge/locus-draw/skill"));
  const guide = (await readFile(url, "utf8")).replaceAll("\r\n", "\n");
  const section = guide.split("## " + heading + "\n")[1]?.split("\n## ")[0];
  const code = section?.match(/^```js\n([\s\S]*?)\n```/m)?.[1];
  assert.ok(code, "Missing JavaScript in " + heading);
  return code;
}

const stages = await run("stages", await exerciseSource("diagrams-js/layout.md", "Custom composition"));
const handoff = stages.scene.elements.find(e => e.type === "arrow");
assert.ok(handoff.startBinding && handoff.endBinding);
const icons = await run("image-pin", `
import { Scene, layout } from "@locus-forge/locus-draw";
const scene = new Scene();
const box = scene.svgComponent("arch_build_package_03-05", {
  ports: { send: { side: "right", u: 1, v: 0.25 } },
});
const destination = layout.pill(scene, "Destination");
scene.connect(box.port("send"), destination);
scene.setRoot(layout.row([box, destination], { gap: 80 }));
await scene.export(process.argv[2]);
`);
const image = icons.scene.elements.find(e => e.type === "image");
const imageArrow = icons.scene.elements.find(e => e.type === "arrow");
assert.equal(imageArrow.startBinding.elementId, image.id);
assert.ok(image.boundElements.some(ref => ref.id === imageArrow.id));
assert.ok(icons.scene.files[image.fileId]);

const branches = await run("branches", await exerciseSource("diagrams-js/layout.md", "Split and rejoin two branches"));
assert.deepEqual(branches.diagnostics, []);
const cards = branches.scene.elements.filter(e => e.type === "rectangle").sort((a, b) => a.y - b.y || a.x - b.x);
const [requestCard, stock, payment, merge] = cards;
const links = branches.scene.elements.filter(e => e.type === "arrow");
assert.equal(links.length, 4);
for (const [branch, slot] of [[stock, 0.25], [payment, 0.75]]) {
  const split = links.find(e => e.endBinding.elementId === branch.id);
  const joinArrow = links.find(e => e.startBinding.elementId === branch.id);
  assert.equal(split.startBinding.elementId, requestCard.id);
  assert.equal(joinArrow.endBinding.elementId, merge.id);
  assert.equal(split.x, requestCard.x + slot * requestCard.width);
  assert.equal(joinArrow.x + joinArrow.points.at(-1)[0], merge.x + slot * merge.width);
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

const guide = "diagrams-js/dependency-and-sequence.md";
const batch = await run("batch", await exerciseSource(guide, "Twenty messages on one canvas"));
assert.deepEqual(batch.diagnostics, []);
const batchArrows = batch.scene.elements.filter(e => e.type === "arrow");
assert.equal(batchArrows.length, 20);
for (const [i, arrow] of batchArrows.entries()) {
  const reply = i % 2 === 1;
  assert.equal(arrow.strokeStyle, reply ? "dashed" : "solid");
  assert.equal(arrow.endArrowhead, "triangle");
  assert.equal(arrow.points.at(-1)[0] < arrow.points[0][0], reply);
  if (i) assert.ok(arrow.y > batchArrows[i - 1].y);
}
assert.ok(batch.scene.elements.some(e => e.text === "20. Token for A10"));

const exercise = await exerciseSource(guide, "One dependency, two calls");
// Change a known participant to another valid one. Shape validation alone
// cannot distinguish this shortcut from an actual dependency.
const shortcut = exercise.replace('id: "hold", from: "api"', 'id: "hold", from: "client"');
assert.notEqual(shortcut, exercise);
const shortcutScript = join(root, "wrong-caller.mjs");
await writeFile(shortcutScript, shortcut);
const wrong = spawnSync(process.execPath, [shortcutScript, join(root, "shortcut")], { encoding: "utf8" });
assert.equal(wrong.status, 1);
assert.match(wrong.stderr, /Check hold: no direct call from client to stock/);
assert.ok(!(await readdir(root)).includes("shortcut"));

const script = join(root, "reservation.mjs");
await writeFile(script, exercise);
const { version } = JSON.parse(await readFile(packageUrl, "utf8"));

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
    if (view === "structure") {
      assert.ok(arrows.every(e => e.endArrowhead === "arrow"));
      assert.deepEqual(arrows.map(e => [e.startBinding.elementId, e.endBinding.elementId]),
        [[frames[0].id, frames[1].id], [frames[1].id, frames[2].id]]);
      continue;
    }
    assert.ok(arrows.every(e => e.endArrowhead === "triangle"));
    assert.ok(elements.some(e => e.text === (action === "cancel" ? "[cancel requested]" : "[confirm requested]")));
    const centers = frames.map(e => e.x + e.width / 2);
    const ending = action === "cancel"
      ? ["Cancel hold", "Cancelled", "Reservation cancelled"]
      : ["Confirm hold", "Confirmed", "Reservation number"];
    const labels = ["Reserve seat", "Hold seat", "Hold token", ...ending];
    const endpoints = [
      [0, 1, "solid"], [1, 2, "solid"], [2, 1, "dashed"],
      [1, 2, "solid"], [2, 1, "dashed"], [1, 0, "dashed"],
    ];
    arrows.sort((a, b) => a.y - b.y);
    assert.equal(arrows.length, labels.length);
    for (const [index, arrow] of arrows.entries()) {
      const [from, to, strokeStyle] = endpoints[index];
      assert.equal(arrow.startBinding, null);
      assert.equal(arrow.endBinding, null);
      assert.equal(arrow.x + arrow.points[0][0], centers[from]);
      assert.equal(arrow.x + arrow.points.at(-1)[0], centers[to]);
      assert.equal(arrow.strokeStyle, strokeStyle);
      const label = elements.find(e => e.text === `${index + 1}. ${labels[index]}`);
      assert.ok(label && label.y > (arrows[index - 1]?.y ?? 0) && label.y < arrow.y, labels[index]);
    }
  }
}
console.log("Installed JS export passed: source move, delivery path and return, manual points, width diagnostic, PNG, SVG reuse, pure-Node HTML, resvg, branch ports, callout and reservation views.");
