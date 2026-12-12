import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { matches } from "../../scripts/check-skill-examples.mjs";

const asset = (file: string) => readFileSync("skills/locus-draw/assets/types/" + file);

describe("rebuilt skill examples", () => {
  it("compares decoded pixels, including valid but unrelated previews", () => {
    const path = "c4-context/draw-code.png";
    const original = asset(path);
    const same = PNG.sync.write(PNG.sync.read(original), { deflateLevel: 1 });
    expect(matches(path, original, same)).toBe(true);
    expect(matches(path, original, asset("c4-component/draw-code.png"))).toBe(false);
    const image = PNG.sync.read(original);
    image.data[0] ^= 1;
    expect(matches(path, original, PNG.sync.write(image))).toBe(false);
  });

  it("detects stale content and changed bindings despite new edit times", () => {
    const path = "c4-context/draw-code.excalidraw";
    const original = asset(path);
    const scene = JSON.parse(original.toString());
    const compare = () => matches(path, original, Buffer.from(JSON.stringify(scene)));
    scene.elements[0].updated++;
    expect(compare()).toBe(true);
    const arrow = scene.elements.find((element: { type: string }) => element.type === "arrow");
    const old = arrow.endBinding.elementId;
    arrow.endBinding.elementId = arrow.startBinding.elementId;
    expect(compare()).toBe(false);
    arrow.endBinding.elementId = old;
    scene.elements[0].x++;
    expect(compare()).toBe(false);
  });
});

describe("C4 visual grammar across authoring routes", () => {
  it.each(["context", "container", "component"])("preserves C4 %s roles, messages and ownership", kind => {
    const load = (route: string) => JSON.parse(asset(`c4-${kind}/${route}.excalidraw`).toString());
    const source = load("plantuml").elements;
    const js = load("draw-code").elements;
    const lines = (elements: Array<{ text?: string }>) =>
      elements.flatMap(element => element.text?.split("\n") ?? []).sort();
    expect(lines(js)).toEqual(lines(source));
    const boundaries = (elements: Array<{ type: string; strokeStyle?: string }>) =>
      elements.filter(e => e.type === "rectangle" && e.strokeStyle === "dashed");
    expect(boundaries(js)).toHaveLength(boundaries(source).length);
    for (const color of new Set(source.map((e: { backgroundColor: string }) => e.backgroundColor))) {
      if (!color || color === "transparent" || color === "#FFFFFF" || color === "#000000") continue;
      expect(js.some((element: { backgroundColor: string }) => element.backgroundColor === color)).toBe(true);
    }
    const arrows = js.filter((e: { type: string }) => e.type === "arrow");
    expect(arrows).toHaveLength(source.filter((e: { type: string }) => e.type === "arrow").length);
    for (const arrow of arrows) {
      expect(arrow.startBinding?.elementId).toBeTruthy();
      expect(arrow.endBinding?.elementId).toBeTruthy();
      expect(arrow.endArrowhead).toBe("triangle");
    }
    expect(load("draw-code").files).toEqual({});
    if (kind === "container") {
      const store = js.find((e: { id: string }) => e.id === "loan-store");
      const curves = js.filter((e: { type: string; groupIds: string[] }) =>
        e.type === "line" && e.groupIds.includes(store.groupIds[0]));
      expect(curves).toHaveLength(2);
      expect(arrows[1].endBinding.elementId).toBe(store.id);
    }
  });
});
