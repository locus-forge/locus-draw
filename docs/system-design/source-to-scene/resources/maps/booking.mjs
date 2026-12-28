// Purpose: Show which service receives a seat reservation.
// Output: Editable scene, PNG and export diagnostics in a new directory.
// Composition: One request between two named, bound cards.
import { Scene, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 7, now: 0, style: "default" });
function service(id, x, title) {
  const box = scene.rect(x, 0, 232, 86, {
    color: "#2c6473", backgroundColor: "#e9f6f6", fillStyle: "solid", cornerRadius: 8,
  });
  box.id = id;
  const caption = scene.text(x, 29, title, { width: 232, size: 23, family: 2, align: "center" });
  return scene.group([box, caption]).withBindingTarget(box);
}
const form = service("form", 0, "Booking form");
const api = service("api", 482, "Booking API");
layout.connectRouted(scene, form, api, {
  from: "right", to: "left", path: "straight", label: "Reserve seat", labelSize: 17, color: "#2c6473", bindings: true,
});
assertNativeBindings(scene.elements);
await scene.export(process.argv[2] ?? "out/booking");
