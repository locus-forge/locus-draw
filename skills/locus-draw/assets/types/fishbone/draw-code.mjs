import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Causes of slow check-in", { size: 25, color: "#19324b", family: 2 });

function card(x, y, label, fill = "#e6f0fb", width = 204, height = 84) {
  const frame = scene.rect(x, y, width, height, {
    color: "#617f99", backgroundColor: fill, roughness: 0, strokeWidth: 1.4,
  });
  const text = scene.text(x + 8, y + (height - label.split("\n").length * 20) / 2, label, {
    width: width - 16, size: 16, family: 2, align: "center", color: "#17324b",
  });
  return scene.group([frame, text]).withBindingTarget(frame);
}

card(0, 72, "Staffing\nNo handoff");
card(0, 322, "Systems\nLong form");
card(586, 197, "Slow check-in", "#fae4dc");

const ink = { color: "#466580", roughness: 0 };
scene.line([[204, 114], [397, 239], [204, 364]], ink);
scene.arrow([[46, 239], [586, 239]], ink);

scene.write(process.argv[2] ?? "draw-code.excalidraw");
