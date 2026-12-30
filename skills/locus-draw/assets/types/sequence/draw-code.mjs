import { buildDiagramSpec } from "@locus-forge/locus-draw";

const spec = {
  template: "sequence.interaction",
  presentation: "classic",
  title: "Sequence · Reservation exchange",
  participants: [
    { id: "client", name: "Client" },
    { id: "reservation-api", name: "Reservation API" },
    { id: "inventory", name: "Inventory" },
  ],
  messages: [
    { id: "reserve-seat", from: "client", to: "reservation-api", label: "Reserve seat", kind: "call" },
    { id: "hold-seat", from: "reservation-api", to: "inventory", label: "Hold seat", kind: "call" },
    { id: "hold-token", from: "inventory", to: "reservation-api", label: "Hold token", kind: "return" },
    { id: "confirm-hold", from: "reservation-api", to: "inventory", label: "Confirm hold (hold token)", kind: "call" },
    { id: "confirmed", from: "inventory", to: "reservation-api", label: "Confirmed", kind: "return" },
    { id: "reservation-number", from: "reservation-api", to: "client", label: "Reservation number", kind: "return" },
  ],
};

const result = buildDiagramSpec(spec, { seed: 608 });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics, null, 2));
for (const diagnostic of result.diagnostics) console.warn(JSON.stringify(diagnostic));
const { left, bottom, width } = result.scene.bounds();
result.scene.text(left, bottom + 6, "API = application programming interface",
  { width, align: "center", family: 2, size: 14, color: "#334155" });
result.scene.write(process.argv[2] ?? "draw-code.excalidraw");
