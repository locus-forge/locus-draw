import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { matches } from "../../scripts/check-skill-examples.mjs";
import { inspectSceneQuality } from "../../src/index.js";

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

describe("C4 visual grammar in JavaScript", () => {
  it("keeps peer application containers equal in size", () => {
    const { elements } = JSON.parse(asset("c4-container/draw-code.excalidraw").toString());
    const [web, api] = ["reader-web", "loan-api"].map(id => elements.find((e: { id: string }) => e.id === id));
    expect(api).toMatchObject({ type: "rectangle", roundness: null, width: web.width, height: web.height });
  });

  it("keeps shipped C4 and sequence keys free of LABEL_WORD_BUDGET warnings", () => {
    for (const kind of ["c4-context", "c4-container", "c4-component", "sequence"]) {
      const scene = JSON.parse(asset(`${kind}/draw-code.excalidraw`).toString());
      const codes = inspectSceneQuality(scene).findings.map(({ code }) => code);
      expect(codes, kind).not.toContain("LABEL_WORD_BUDGET");
    }
  });

  it("keeps peer components equal and in delivery order", () => {
    const { elements } = JSON.parse(asset("c4-component/draw-code.excalidraw").toString());
    const ids = ["job-input", "message-formatter", "delivery-adapter"];
    const frames = ids.map(id => elements.find((e: { id: string }) => e.id === id));
    const { width, height } = frames[0];
    for (const [i, frame] of frames.entries()) {
      expect(frame).toMatchObject({ type: "rectangle", roundness: null, width, height });
      if (i > 0) expect(frame.y).toBeGreaterThan(frames[i - 1].y + height);
    }
  });


  it.each([
    {
      kind: "context",
      boundaries: 0,
      colors: ["#08427B", "#1168BD", "#576B7D"],
      roles: ["«person»", "«system»", "«external_system»", "«external_system»"],
      connections: [
        ["visitor", "permit-portal", "Submits visitor details"],
        ["permit-portal", "identity-registry", "Requests identity verification"],
        ["permit-portal", "mail-relay", "Requests permit delivery"],
      ],
    },
    {
      kind: "container",
      boundaries: 1,
      colors: ["#2D6BA2"],
      roles: ["[system]", "«container»", "«container»", "«container»"],
      connections: [
        ["reader-web", "loan-api", "Requests a loan\n[HTTPS]"],
        ["loan-api", "loan-store", "Records the loan\n[SQL]"],
      ],
    },
    {
      kind: "component",
      boundaries: 2,
      colors: ["#85BBF0", "#576B7D"],
      roles: ["«component»", "«component»", "«component»", "[system]", "[container]", "«external_system»"],
      connections: [
        ["job-input", "message-formatter", "Passes message"],
        ["message-formatter", "delivery-adapter", "Passes prepared\ncontent"],
        ["delivery-adapter", "sms-gateway", "Sends prepared content\n[HTTPS]"],
      ],
    },
  ])("preserves $kind roles, messages and ownership", ({ kind, boundaries, colors, roles, connections }) => {
    const { elements, files } = JSON.parse(asset(`c4-${kind}/draw-code.excalidraw`).toString());
    const labels: string[] = elements.filter((e: { type: string }) => e.type === "text")
      .map((e: { text: string }) => e.text);
    expect(labels.filter(label => roles.includes(label))).toEqual(roles);
    expect(labels[0]).toContain("C4");
    expect(labels[0]).toContain(kind);
    expect(labels.some(label => label.startsWith("Key") && label.includes("Arrow"))).toBe(true);
    if (kind === "component") {
      expect(labels.filter(label => label === "[Technology unconfirmed]")).toHaveLength(3);
    }
    expect(elements.filter((e: { type: string; strokeStyle?: string }) =>
      e.type === "rectangle" && e.strokeStyle === "dashed")).toHaveLength(boundaries);
    for (const color of colors) {
      expect(elements.some((e: { backgroundColor: string }) => e.backgroundColor === color)).toBe(true);
    }
    const arrows = elements.filter((e: { type: string }) => e.type === "arrow");
    expect(arrows).toHaveLength(connections.length);
    connections.forEach(([from, to, caption], index) => {
      const arrow = arrows[index];
      expect(arrow.startBinding?.elementId).toBe(from);
      expect(arrow.endBinding?.elementId).toBe(to);
      expect(arrow.endArrowhead).toBe("triangle");
      expect(labels).toContain(caption);
    });
    expect(files).toEqual({});
    if (kind === "container") {
      const store = elements.find((e: { id: string }) => e.id === "loan-store");
      const curves = elements.filter((e: { type: string; groupIds: string[] }) =>
        e.type === "line" && e.groupIds.includes(store.groupIds[0]));
      expect(curves).toHaveLength(2);
    }
  });
});

describe("reservation sequence as a standalone scene", () => {
  it("keeps both Inventory calls with Reservation API and each reply with its caller", () => {
    const { elements } = JSON.parse(asset("sequence/draw-code.excalidraw").toString());
    const labels = elements.filter((e: { type: string }) => e.type === "text");
    const arrows = elements.filter((e: { type: string }) => e.type === "arrow");
    const participants = ["Client", "Reservation API", "Inventory"];
    const centers = participants.map(name => {
      const header = labels.find((e: { text: string }) => e.text === name);
      return header.x + header.width / 2;
    });
    expect(new Set(centers).size).toBe(3);
    const expected = [
      ["Client", "Reservation API", "Reserve seat", "solid"],
      ["Reservation API", "Inventory", "Hold seat", "solid"],
      ["Inventory", "Reservation API", "Hold token", "dashed"],
      ["Reservation API", "Inventory", "Confirm hold (hold token)", "solid"],
      ["Inventory", "Reservation API", "Confirmed", "dashed"],
      ["Reservation API", "Client", "Reservation number", "dashed"],
    ];
    const { width } = PNG.sync.read(asset("sequence/draw-code.png"));
    expect(arrows).toHaveLength(expected.length);
    expect(labels.every((e: { fontFamily: number }) => e.fontFamily === 2)).toBe(true);
    let previousY = 0;
    for (const [i, [from, to, text, strokeStyle]] of expected.entries()) {
      const arrow = arrows[i];
      const caption = labels.filter((e: { text: string }) => e.text === `${i + 1}. ${text}`);
      expect(caption).toHaveLength(1);
      expect(caption[0].fontSize * 500 / width).toBeGreaterThanOrEqual(11.5);
      expect(caption[0].y).toBeGreaterThan(previousY);
      expect(caption[0].y + caption[0].height).toBeLessThan(arrow.y);
      expect(arrow).toMatchObject({ strokeStyle, endArrowhead: "triangle" });
      expect(arrow.x + arrow.points[0][0]).toBe(centers[participants.indexOf(from)]);
      expect(arrow.x + arrow.points.at(-1)[0]).toBe(centers[participants.indexOf(to)]);
      previousY = arrow.y;
    }
  });
});
