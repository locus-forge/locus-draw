import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Orders to a sales report", { size: 25, color: "#19324b", family: 2 });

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

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

scene.rect(290, 58, 598, 190, { dashed: true, roughness: 0, color: "#849caf" });
note(310, 79, "Data cluster");

const orders = card(0, 128, "Order service");
const ingest = card(308, 128, "Ingest job");
const store = card(666, 128, "Analytics store", "#def2e9");
const analyst = card(1018, 128, "Analyst");

connect(orders, ingest);
connect(ingest, store);
connect(store, analyst);
note(235, 141, "events");
note(554, 141, "daily totals");
note(905, 141, "sales report");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
