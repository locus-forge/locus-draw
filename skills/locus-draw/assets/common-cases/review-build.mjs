import { Scene } from "@locus-forge/locus-draw";
import { connectRouted } from "@locus-forge/locus-draw/layout";

const scene = new Scene({ seed: 42, now: 1 });

function card(id, title, x, y, width, height) {
  const frame = scene.rect(x, y, width, height, { color: "#285668" });
  Object.assign(frame, { id, backgroundColor: "#e6f2f2", roughness: 0 });
  const label = scene.text(x + 18, y + 24, title, { width: width - 36, size: 28, color: "#173d4b" });
  label.id = id + "-label";
  return scene.group([frame, label]).withBindingTarget(frame);
}

const review = card("review", "Review", 1119, 213, 333, 171);
const build = card("build", "Build", 1034, 566, 418, 173);
connectRouted(scene, review, build, { from: "bottom", to: "top", path: "orthogonal", bindings: true });
await scene.export(process.argv[2] ?? "out/review-build");
