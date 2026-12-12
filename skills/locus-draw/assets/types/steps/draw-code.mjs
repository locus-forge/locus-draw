import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Publish a revision", { size: 25, color: "#19324b", family: 2 });

function card(x, y, label, fill = "#e6f0fb", width = 204, height = 84) {
  const frame = scene.rect(x, y, width, height, {
    color: "#617f99", backgroundColor: fill, roughness: 0, strokeWidth: 1.4,
  });
  const text = scene.text(x + 8, y + (height - label.split("\n").length * 20) / 2, label, {
    width: width - 16, size: 16, family: 2, align: "center", color: "#17324b",
  });
  return scene.group([frame, text]).withBindingTarget(frame);
}

function connect(a, b, from = "right", to = "left", options = {}) {
  return layout.connect(scene, a, b, {
    from, to, path: "straight", bindings: true, color: "#446780", ...options,
  });
}

const draft = card(0, 70, "1. Draft\nWrite the change");
const check = card(284, 70, "2. Check\nRead the preview");
const publish = card(568, 70, "3. Publish\nSend the revision", "#d9f1e5");

connect(draft, check);
connect(check, publish);

scene.write(process.argv[2] ?? "draw-code.excalidraw");
