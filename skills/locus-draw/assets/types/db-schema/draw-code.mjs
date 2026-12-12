import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Accounts and purchases", { size: 25, color: "#19324b", family: 2 });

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

const account = card(0, 72, "Account\naccount_id : int · PK\nemail : text · UNIQUE", "#e6f0fb", 244, 142);
const purchase = card(494, 72, "Purchase\naccount_id : int · PK, FK\npurchase_no : int · PK\nplaced_on : date\nINDEX (placed_on)", "#def2e9", 264, 142);

const relation = connect(account, purchase);
relation.startArrowhead = "crowfoot_one";
relation.endArrowhead = "crowfoot_many";
note(286, 99, "account_id = account_id");
note(294, 161, "one to zero or many");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
