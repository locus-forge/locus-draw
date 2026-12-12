import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Orders · types and ownership", { size: 25, color: "#19324b", family: 2 });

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

const order = card(380, 264, "Order\n− id: String\n+ total(): Money");
const line = card(760, 264, "LineItem\n− quantity: Integer\n+ subtotal(): Money");
const billable = card(380, 64, "«interface» Billable\n+ total(): Money");
const express = card(380, 464, "ExpressOrder\n# surcharge: Money\n+ quote(): Money");
const tax = card(0, 264, "TaxService");
const product = card(760, 464, "Product");
const catalog = card(760, 64, "Catalog");

connect(express, order, "top", "bottom").endArrowhead = "triangle_outline";
connect(order, billable, "top", "bottom", { dashed: true }).endArrowhead = "triangle_outline";
connect(order, tax, "left", "right", { dashed: true });
const owns = connect(order, line);
owns.startArrowhead = "diamond";
owns.endArrowhead = null;
note(602, 275, "1");
note(700, 275, "1..*");
connect(line, product, "bottom", "top");
note(880, 356, "0..*");
note(880, 435, "1");
const collection = connect(catalog, product, "right", "right", { path: "outer", outerSide: "right", outerGap: 55 });
collection.startArrowhead = "diamond_outline";
collection.endArrowhead = null;

scene.write(process.argv[2] ?? "draw-code.excalidraw");
