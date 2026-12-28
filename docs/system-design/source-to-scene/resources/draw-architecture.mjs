// Purpose: Locate the owners of scene composition, rendering and file publication.
// Output: Editable component diagram and PNG for the system design guide.
// Composition: Three public operations with the two image renderers in parallel.
import { Scene, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 15, now: 0, style: "default" });
const ink = "#173452", caption = "#48627c";
const paint = {
  source: ["#234c82", "#eaf1fb"],
  output: ["#196552", "#e8f6ef"],
  renderer: ["#66428b", "#f4effb"],
};
function text(x, y, value, size, color = ink, width) {
  return scene.text(x, y, value, { family: 2, size, color, lineHeight: 1.22, width });
}
function block(id, x, y, width, label, detail, palette = paint.source) {
  const [color, backgroundColor] = palette;
  const box = scene.rect(x, y, width, 104, {
    color, backgroundColor, strokeWidth: 1.4, roughness: 0, fillStyle: "solid", cornerRadius: 10,
  });
  box.id = id;
  const title = text(x + 16, y + 14, label, 22, color, width - 32);
  const body = text(x + 16, y + 51, detail, 17, ink, width - 32);
  return scene.group([box, title, body]).withBindingTarget(box);
}
function wire(a, b, fromSlot = 0.5, toSlot = 0.5) {
  layout.connectRouted(scene, a, b, {
    from: { side: "right", slot: fromSlot }, to: { side: "left", slot: toSlot },
    path: "orthogonal", cornerRadius: 9, strokeWidth: 1.6, color: caption, bindings: true,
  });
}

text(0, 0, "How Locus Draw writes a scene", 36);
text(0, 55, "Only image export starts a renderer. The script chooses which artifacts to write.", 20, caption);
const source = block("scene", 0, 262, 235, "Scene", "JavaScript objects,\nlabels and bindings");
const write = block("write", 320, 118, 242, "scene.write()", "Serialize editable\nscene data.");
const html = block("html", 320, 262, 242, "scene.writeHtml()", "Embed SVG and viewer\nin a single document.");
const exportJob = block("export", 320, 478, 242, "scene.export()", "Snapshot the scene.\nSelect a renderer.");
const editor = block("editor", 646, 406, 256, "Chromium", "Restore in Excalidraw.\nVerify arrow bindings.", paint.renderer);
const staticImage = block("static", 646, 550, 256, "resvg", "Rasterize a supported\nscene in Node.js.", paint.renderer);
const publisher = block("publisher", 998, 478, 282, "Export directory", "Scene, PNG, diagnostics\nand optional SVG", paint.output);
const json = block("json", 998, 118, 282, "Editable file", "Excalidraw JSON", paint.output);
const viewer = block("viewer", 998, 262, 282, "HTML viewer", "Self-contained SVG view", paint.output);
wire(source, write, 0.2);
wire(source, html);
wire(source, exportJob, 0.8);
wire(write, json);
wire(html, viewer);
wire(exportJob, editor, 0.24);
wire(exportJob, staticImage, 0.76);
wire(editor, publisher, 0.5, 0.24);
wire(staticImage, publisher, 0.5, 0.76);
assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/draw-components");
