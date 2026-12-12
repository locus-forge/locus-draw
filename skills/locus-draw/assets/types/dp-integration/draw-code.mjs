import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Data platform · inputs and consumers", { size: 25, color: "#19324b", family: 2 });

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

scene.rect(373, 96, 634, 238, { dashed: true, roughness: 0, color: "#849caf" });
note(397, 118, "Data platform");

const orders = card(0, 80, "Orders");
const ingest = card(392, 171, "Ingest");
const invoices = card(0, 262, "Invoices");
const publish = card(784, 171, "Publish");
const finance = card(1176, 80, "Finance");
const ops = card(1176, 262, "Operations");

connect(orders, ingest);
connect(invoices, ingest);
connect(ingest, publish);
connect(publish, finance);
connect(publish, ops);
note(247, 105, "order events");
note(249, 304, "invoice lines");
note(638, 178, "validated rows");
note(1044, 105, "daily ledger");
note(1030, 304, "shipment view");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
