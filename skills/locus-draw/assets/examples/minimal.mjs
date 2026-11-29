import { Scene, diagram } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? "out/shop-context.excalidraw";
const scene = new Scene({ seed: 42 });
const graph = diagram.flow(scene, {
  title: "Shop context",
  layout: { columnGap: 160 },
});

graph.node("customer", { title: "Customer", bullets: ["Starts checkout"] });
graph.node("shop", { title: "Shop", bullets: ["Accepts an order request"] });
graph.row("checkout", ["customer", "shop"]);
graph.edge("customer", "shop", {
  id: "customer-shop",
  label: "submits a cart (HTTPS)",
  kind: "primary",
});

graph.layout();
graph.assertHealthy();
scene.write(output);
