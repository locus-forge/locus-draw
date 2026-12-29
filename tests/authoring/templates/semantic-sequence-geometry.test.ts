import { readFileSync } from "node:fs";
import { vi } from "vitest";

const geometryMock = vi.hoisted(() => ({ force: false }));

vi.mock("../../../src/authoring/validate.js", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../src/authoring/validate.js")>();
  return {
    ...original,
    validateDiagram: vi.fn((input: Parameters<typeof original.validateDiagram>[0]) => {
      if (!geometryMock.force) {
        return original.validateDiagram(input);
      }
      const issue = {
        code: "arrow-through-block" as const,
        severity: "error" as const,
        message: "forced sequence geometry failure",
        ids: ["query", "access-rule"],
      };
      return {
        ok: false,
        issues: [issue],
        errors: [issue],
        warnings: [],
      };
    }),
  };
});

import {
  SequenceInteractionSpec,
  buildDiagramSpec,
  inspectSceneQuality,
  translate,
  validateDiagramSpec,
} from "../../../src/index.js";
import { getElementMeta } from "../../../src/authoring/htmlMeta.js";
import type { ElementLike, PointTuple } from "../../../src/index.js";
import { afterEach, describe, expect, it } from "vitest";

afterEach(() => {
  geometryMock.force = false;
  vi.clearAllMocks();
});

function canonicalSpec(): SequenceInteractionSpec {
  return JSON.parse(
    readFileSync(
      new URL("../../fixtures/authoring/sequence_interaction_spec.json", import.meta.url),
      "utf8",
    ),
  ) as SequenceInteractionSpec;
}

describe("sequence.interaction geometry", () => {
  it("renders ordered participants, monotonic events, direction, and dashed returns", () => {
    const result = buildDiagramSpec(canonicalSpec(), { seed: 77 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.geometry).toEqual({
      ok: true,
      issues: [],
      errors: [],
      warnings: [],
    });
    const participantX = result.metadata.participants.map(
      (participant) => participant.bounds.centerX,
    );
    expect(participantX).toEqual([...participantX].sort((a, b) => a - b));

    const messageY = result.metadata.messages.map((message) => message.points[0][1]);
    expect(messageY.every((y, index) => index === 0 || y > messageY[index - 1]))
      .toBe(true);
    for (const message of result.metadata.messages) {
      const from = result.metadata.participants.find(
        (participant) => participant.id === message.from,
      )!;
      const to = result.metadata.participants.find(
        (participant) => participant.id === message.to,
      )!;
      expect(message.points[0][0]).toBe(from.bounds.centerX);
      expect(message.points.at(-1)?.[0]).toBe(to.bounds.centerX);
    }

    const returned = result.metadata.messages.find(
      (message) => message.kind === "return",
    )!;
    const returnArrow = result.scene.elements.find(
      (element) => element.id === returned.elementIds[0],
    );
    expect(returnArrow?.strokeStyle).toBe("dashed");
    expect(returned.points[0][0]).toBeGreaterThan(returned.points[1][0]);
  });

  it("fits a maximum-length adjacent label in at most two lines without loss", () => {
    const label = "x".repeat(100);
    const value: SequenceInteractionSpec = {
      template: "sequence.interaction",
      title: "Long label",
      participants: [
        { id: "left", name: "Left participant" },
        { id: "right", name: "Right participant" },
      ],
      messages: [{ id: "long", from: "left", to: "right", label }],
    };

    const result = buildDiagramSpec(value, { seed: 13 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const message = result.metadata.messages[0];
    const labelElement = result.scene.elements.find(
      (element) => element.id === message.elementIds[1],
    );
    const text = String(labelElement?.text);
    expect(text.split("\n")).toHaveLength(2);
    expect(text.replaceAll(/\s/g, "")).toBe(`1.${label}`);
    expect(Number(labelElement?.fontSize)).toBeGreaterThanOrEqual(11);
    expect(result.geometry.warnings).toEqual([]);
    expect(message.labelBounds.width).toBeLessThanOrEqual(
      Math.abs(message.points[1][0] - message.points[0][0]),
    );
  });

  it("measures participant headers so every accepted name renders without overflow", () => {
    const name = `A ${"x".repeat(58)}`;
    const value: SequenceInteractionSpec = {
      template: "sequence.interaction",
      title: "Measured headers",
      participants: [
        { id: "left", name },
        { id: "right", name: "Right participant" },
      ],
      messages: [{ id: "request", from: "left", to: "right", label: "request" }],
    };

    const result = buildDiagramSpec(value, { seed: 17 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const participant = result.metadata.participants[0];
    const title = result.scene.elements.find(
      (element) =>
        participant.elementIds.includes(String(element.id))
        && element.type === "text",
    );
    expect(participant.bounds.width).toBeGreaterThan(280);
    expect(String(title?.text).replaceAll(/\s/g, "")).toBe(
      name.replaceAll(/\s/g, ""),
    );
    expect(String(title?.text).split("\n")).toHaveLength(2);
    expect(Number(title?.fontSize)).toBeGreaterThanOrEqual(13);
    expect(result.geometry.warnings).toEqual([]);
  });

  it("measures the title band so a maximum accepted title is fully visible", () => {
    const title = `A ${"W".repeat(78)}`;
    const value: SequenceInteractionSpec = {
      template: "sequence.interaction",
      title,
      participants: [
        { id: "left", name: "Left participant" },
        { id: "right", name: "Right participant" },
      ],
      messages: [{ id: "request", from: "left", to: "right", label: "request" }],
    };

    const result = buildDiagramSpec(value, { seed: 18 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const titleElement = result.scene.elements.find(
      (element) =>
        element.type === "text"
        && String(element.text).replaceAll(/\s/g, "")
          === title.replaceAll(/\s/g, ""),
    );
    expect(String(titleElement?.text).split("\n").length).toBeLessThanOrEqual(2);
    expect(Number(titleElement?.fontSize)).toBeGreaterThanOrEqual(18);
    expect(Number(titleElement?.y) + Number(titleElement?.height)).toBeLessThan(
      result.metadata.participants[0].bounds.top,
    );
    expect(result.geometry.warnings).toEqual([]);
  });

  it("keeps measured notes in a right rail and reserves their row height", () => {
    const result = buildDiagramSpec(canonicalSpec(), { seed: 19 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const note = result.metadata.notes[0];
    const lastLifelineX = result.metadata.participants.at(-1)!.bounds.centerX;
    const attached = result.metadata.messages.find(
      (message) => message.id === note.message,
    )!;
    const next = result.metadata.messages[
      result.metadata.messages.findIndex((message) => message.id === note.message) + 1
    ];
    expect(note.bounds.left).toBeGreaterThan(lastLifelineX);
    expect(note.bounds.top).toBeLessThanOrEqual(attached.points[0][1]);
    expect(note.bounds.bottom).toBeGreaterThan(attached.points[0][1]);
    expect(next.points[0][1]).toBeGreaterThan(note.bounds.bottom);
    expect(note.leaderPoints[0][1]).toBe(attached.points[0][1]);
    expect(note.leaderPoints.at(-1)?.[0]).toBe(note.bounds.left);
  });

  it("extends every lifeline below the final event and preserves editable inventory", () => {
    const result = buildDiagramSpec(canonicalSpec(), { seed: 29 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const finalMessageY = result.metadata.messages.at(-1)!.points[0][1];
    for (const participant of result.metadata.participants) {
      expect(participant.lifeline.points[0][1]).toBeGreaterThan(
        participant.bounds.bottom,
      );
      expect(participant.lifeline.points[1][1]).toBeGreaterThan(finalMessageY);
    }
    expect(result.scene.elements.every((element) => element.type !== "image"))
      .toBe(true);
    expect(result.scene.elements.some((element) => element.type === "rectangle"))
      .toBe(true);
    expect(result.scene.elements.some((element) => element.type === "text"))
      .toBe(true);
    expect(result.scene.elements.some((element) => element.type === "line"))
      .toBe(true);
    expect(result.scene.elements.some((element) => element.type === "arrow"))
      .toBe(true);
  });

  it("is deterministic for metadata and element id/type inventory", () => {
    const first = buildDiagramSpec(canonicalSpec(), { seed: 42 });
    const second = buildDiagramSpec(canonicalSpec(), { seed: 42 });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }
    expect(second.metadata).toEqual(first.metadata);
    expect(
      second.scene.elements.map(({ id, type }) => ({ id, type })),
    ).toEqual(
      first.scene.elements.map(({ id, type }) => ({ id, type })),
    );
  });

  it("maps hard geometry failure to message before note and exposes no scene", () => {
    geometryMock.force = true;

    const result = buildDiagramSpec(canonicalSpec(), { seed: 31 });

    expect(result.ok).toBe(false);
    expect("scene" in result).toBe(false);
    expect(result.geometry?.ok).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: "GEOMETRY_ERROR",
        path: "$.messages[1]",
        severity: "error",
      }),
    ]);
  });

  it("renders self-messages on first, middle, and last participants with clean U-loops, notes, and role metadata", () => {
    const value: SequenceInteractionSpec = {
      template: "sequence.interaction",
      title: "Self-message lifecycle",
      palette: "c4-blue",
      participants: [
        { id: "client", name: "Client" },
        { id: "worker", name: "Worker" },
        { id: "engine", name: "Engine" },
      ],
      messages: [
        {
          id: "m-first",
          from: "client",
          to: "client",
          label: "validate local input",
          kind: "call",
        },
        {
          id: "m-forward",
          from: "client",
          to: "worker",
          label: "dispatch job",
          kind: "call",
        },
        {
          id: "m-middle",
          from: "worker",
          to: "worker",
          label: "run cross-validation and parity check",
          kind: "return",
          status: "risk",
        },
        {
          id: "m-deliver",
          from: "worker",
          to: "engine",
          label: "publish artifact",
          kind: "call",
        },
        {
          id: "m-last",
          from: "engine",
          to: "engine",
          label: "verify schema, hash digest, and dry-run admission before activating profile",
          kind: "call",
          status: "changed",
        },
      ],
      notes: [
        {
          id: "n-first",
          message: "m-first",
          text: "Self-loop on first participant",
        },
        {
          id: "n-middle",
          message: "m-middle",
          text: "Self-loop on middle participant with risk status",
        },
        {
          id: "n-last",
          message: "m-last",
          text: "Self-loop on last participant pushes note rail clear of label",
        },
      ],
    };

    const result = buildDiagramSpec(value, { seed: 42 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.geometry).toEqual({
      ok: true,
      issues: [],
      errors: [],
      warnings: [],
    });

    const centers = new Map(
      result.metadata.participants.map((participant) => [
        participant.id,
        participant.bounds.centerX,
      ]),
    );
    const [clientX, workerX, engineX] = [
      centers.get("client")!,
      centers.get("worker")!,
      centers.get("engine")!,
    ];

    for (const [id, x, nextBoundary] of [
      ["m-first", clientX, workerX],
      ["m-middle", workerX, engineX],
      ["m-last", engineX, result.metadata.notes[2].bounds.left],
    ] as const) {
      const message = result.metadata.messages.find((item) => item.id === id)!;
      expect(message.points).toHaveLength(4);
      const [[x0, topY], [x1, topY2], [x2, bottomY], [x3, bottomY2]] = message.points;
      expect(x0).toBe(x);
      expect(x3).toBe(x);
      expect(x1).toBe(x + 56);
      expect(x2).toBe(x + 56);
      expect(topY2).toBe(topY);
      expect(bottomY2).toBe(bottomY);
      expect(bottomY - topY).toBe(28);

      // Label sits strictly to the right of the lifeline and strictly left of next lifeline / note rail.
      expect(message.labelBounds.left).toBeGreaterThan(x);
      expect(message.labelBounds.right).toBeLessThan(nextBoundary);
      expect(message.labelBounds.bottom).toBeLessThan(topY);

      // Note leader starts from [x + 56, (topY + bottomY) / 2] and connects to note left edge.
      const note = result.metadata.notes.find((item) => item.message === id)!;
      const midY = (topY + bottomY) / 2;
      expect(note.leaderPoints).toEqual([
        [x + 56, midY],
        [note.bounds.left, midY],
      ]);
      expect(note.bounds.top).toBeLessThanOrEqual(midY);
      expect(note.bounds.bottom).toBeGreaterThanOrEqual(midY);
    }

    // Check kind styling and semantic role metadata propagation.
    const middleMsg = result.metadata.messages.find((item) => item.id === "m-middle")!;
    const middleArrow = result.scene.elements.find((el) => el.id === middleMsg.elementIds[0])!;
    const middleLabel = result.scene.elements.find((el) => el.id === middleMsg.elementIds[1])!;
    expect(middleArrow.strokeStyle).toBe("dashed");
    expect(getElementMeta(middleArrow)?.role).toBe("risk");
    expect(getElementMeta(middleLabel)?.role).toBe("risk");

    const lastMsg = result.metadata.messages.find((item) => item.id === "m-last")!;
    const lastArrow = result.scene.elements.find((el) => el.id === lastMsg.elementIds[0])!;
    expect(lastArrow.strokeStyle).toBe("solid");
    expect(getElementMeta(lastArrow)?.role).toBe("changed");
  });

  it("renders phase dividers in vertical message order without overlapping headers, messages, or notes", () => {
    const value: SequenceInteractionSpec = {
      template: "sequence.interaction",
      title: "Phased deployment",
      palette: "c4-blue",
      participants: [
        { id: "dev", name: "Developer" },
        { id: "ci", name: "CI Runner" },
        { id: "prod", name: "Production" },
      ],
      messages: [
        { id: "m1", from: "dev", to: "ci", label: "push commit", kind: "call" },
        { id: "m2", from: "ci", to: "ci", label: "run test suite", kind: "call" },
        { id: "m3", from: "ci", to: "prod", label: "deploy artifact", kind: "call" },
        { id: "m4", from: "prod", to: "dev", label: "confirm healthy", kind: "return" },
      ],
      notes: [
        { id: "n1", message: "m1", text: "Triggers pipeline" },
        { id: "n3", message: "m3", text: "Canary rollout" },
      ],
      // Deliberately provide phases out of message order to verify layout follows message order.
      phases: [
        { id: "phase-deliver", beforeMessage: "m3", label: "2. Deliver & verify" },
        { id: "phase-build", beforeMessage: "m1", label: "1. Build & test" },
      ],
    };

    const result = buildDiagramSpec(value, { seed: 55 });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.geometry).toEqual({
      ok: true,
      issues: [],
      errors: [],
      warnings: [],
    });
    expect(result.metadata.phases).toHaveLength(2);
    const buildPhase = result.metadata.phases!.find((p) => p.id === "phase-build")!;
    const deliverPhase = result.metadata.phases!.find((p) => p.id === "phase-deliver")!;
    const headerBottom = Math.max(
      ...result.metadata.participants.map((p) => p.bounds.bottom),
    );
    const m1 = result.metadata.messages[0];
    const m2 = result.metadata.messages[1];
    const m3 = result.metadata.messages[2];
    const n1 = result.metadata.notes[0];
    const n3 = result.metadata.notes[1];

    // Phase 1 sits cleanly below headers and above m1.
    expect(buildPhase.bounds.top).toBeGreaterThan(headerBottom);
    expect(buildPhase.bounds.bottom).toBeLessThan(m1.labelBounds.top);
    expect(buildPhase.bounds.bottom).toBeLessThan(n1.bounds.top);

    // Phase 2 sits cleanly below m2 loop bottom and above m3 & n3.
    expect(deliverPhase.bounds.top).toBeGreaterThan(m2.points[2][1]);
    expect(deliverPhase.bounds.bottom).toBeLessThan(m3.labelBounds.top);
    expect(deliverPhase.bounds.bottom).toBeLessThan(n3.bounds.top);

    // Dashed divider spans leftEdge to rightEdge of lifeline band.
    const leftEdge = result.metadata.participants[0].bounds.left;
    const rightEdge = result.metadata.participants.at(-1)!.bounds.right;
    expect(buildPhase.dividerPoints[0][0]).toBe(leftEdge);
    expect(buildPhase.dividerPoints[1][0]).toBe(rightEdge);
    expect(buildPhase.dividerPoints[0][1]).toBe(buildPhase.dividerPoints[1][1]);
    expect(buildPhase.bounds.right).toBeLessThan(n1.bounds.left);

    // Verify dashed divider line and role metadata.
    const dividerLine = result.scene.elements.find((el) => el.id === buildPhase.elementIds[0])!;
    const phaseFrame = result.scene.elements.find((el) => el.id === buildPhase.elementIds[1])!;
    const phaseText = result.scene.elements.find((el) => el.id === buildPhase.elementIds[2])!;
    expect(dividerLine.strokeStyle).toBe("dashed");
    expect(getElementMeta(dividerLine)?.role).toBe("note");
    expect(getElementMeta(phaseFrame)?.role).toBe("note");
    expect(getElementMeta(phaseText)?.textRole).toBe("title");
  });

  it("keeps wide-glyph 60-character phase banners and last-participant self-messages inside their boxes in HTML SVG", () => {
    const widePhaseLabel = "W".repeat(60);
    const wideSelfLabel = "W".repeat(60);
    for (const withNote of [false, true]) {
      const result = buildDiagramSpec({
        template: "sequence.interaction",
        title: "Wide glyph stress check",
        participants: [
          { id: "client", name: "Client" },
          { id: "worker", name: "Worker" },
        ],
        phases: [
          { id: "ph-wide", beforeMessage: "m1", label: widePhaseLabel },
        ],
        messages: [
          { id: "m1", from: "client", to: "worker", label: "Dispatch job", kind: "call" },
          { id: "m2", from: "worker", to: "worker", label: wideSelfLabel, kind: "call" },
        ],
        ...(withNote
          ? { notes: [{ id: "n2", message: "m2", text: "Note beside wide self-message" }] }
          : {}),
      }, { seed: 77 });
      expect(result.ok, result.ok ? "" : JSON.stringify(result.diagnostics)).toBe(true);
      if (!result.ok) return;

      const htmlSvg = result.scene.renderHtml({ theme: "t3-adaptive" }).artifact.pages[0].svg;
      const phase = result.metadata.phases![0];
      const selfMsg = result.metadata.messages[1];
      // Phase label rendered in HTML stays within its planned banner height without overflowing onto m1.
      expect(phase.bounds.bottom).toBeLessThan(result.metadata.messages[0].labelBounds.top);
      // Wide phase label renders as a single tspan inside its planned banner without overflowing onto m1.
      const phaseTextMatch = new RegExp(`<text\\b[^>]*data-locus-text-role="title"[^>]*>((?:(?!</text>)[\\s\\S])*?${widePhaseLabel.slice(0, 12)}(?:(?!</text>)[\\s\\S])*?)</text>`).exec(htmlSvg);
      expect(phaseTextMatch).toBeTruthy();
      expect((phaseTextMatch![1].match(/<tspan\b/g) ?? []).length).toBe(1);

      // Wide self-message label stays on 1 tspan and never wraps onto the upper loop segment.
      const selfTextMatch = new RegExp(`<text\\b[^>]*>((?:(?!</text>)[\\s\\S])*?2\\. ${wideSelfLabel.slice(0, 12)}(?:(?!</text>)[\\s\\S])*?)</text>`).exec(htmlSvg);
      expect(selfTextMatch).toBeTruthy();
      expect((selfTextMatch![1].match(/<tspan\b/g) ?? []).length).toBe(1);
      expect(selfMsg.labelBounds.bottom).toBeLessThan(selfMsg.points[0][1]);
      if (withNote) {
        expect(selfMsg.labelBounds.right).toBeLessThan(result.metadata.notes[0].bounds.left);
      }
    }
  });

  it("keeps omitted phases absent and produces deterministic byte-identical legacy JSON", () => {
    const input = canonicalSpec();
    const first = buildDiagramSpec(input, { seed: 42 });
    const second = buildDiagramSpec(structuredClone(input), { seed: 42 });
    const validated = validateDiagramSpec(input, { seed: 42 });

    expect(validated.ok).toBe(true);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!validated.ok || !first.ok || !second.ok) {
      return;
    }
    expect("phases" in validated.value).toBe(false);
    expect("phases" in first.metadata).toBe(false);
    const normalizeUpdated = (json: string) => json.replace(/"updated":\s*\d+/g, '"updated": 0');
    expect(normalizeUpdated(first.scene.toJson({ indent: 2 }))).toBe(
      normalizeUpdated(second.scene.toJson({ indent: 2 })),
    );
  });

  it("builds a 14-message, 4-phase, 6-self-message, 5-note trace with valid geometry and readability diagnostics at 1280px and 728px", () => {
    const trace: SequenceInteractionSpec = {
      template: "sequence.interaction",
      title: "Model release lifecycle: contract freeze to staging admission",
      palette: "c4-blue",
      participants: [
        { id: "owner", name: "Release Owner (Contract & gate)" },
        { id: "trainer", name: "Training Pipeline (Data & fit)" },
        { id: "verifier", name: "Evaluation & Packaging (Audit v3)" },
        { id: "staging", name: "Staging Runtime (Profile & admit)" },
      ],
      phases: [
        { id: "p-intake", beforeMessage: "m1", label: "1. INTAKE & FREEZE" },
        { id: "p-train", beforeMessage: "m4", label: "2. TRAIN & EVALUATE" },
        { id: "p-seal", beforeMessage: "m8", label: "3. PACKAGE & VERIFY" },
        { id: "p-deliver", beforeMessage: "m11", label: "4. DECIDE & ADMIT" },
      ],
      messages: [
        { id: "m1", from: "owner", to: "trainer", label: "Freeze contract, experiment variant, and manifest", kind: "call" },
        { id: "m2", from: "trainer", to: "trainer", label: "Build normalized feature recipe (7 base columns)", kind: "call", status: "risk" },
        { id: "m3", from: "trainer", to: "trainer", label: "Run preflight checks and disk budget verification", kind: "call" },
        { id: "m4", from: "trainer", to: "trainer", label: "Train cross-validation folds, final fit, and parity", kind: "call" },
        { id: "m5", from: "trainer", to: "verifier", label: "Hand off model bundle v4 and validation predictions", kind: "call" },
        { id: "m6", from: "verifier", to: "verifier", label: "Score replay suite across fee stress scenarios", kind: "call" },
        { id: "m7", from: "verifier", to: "owner", label: "Return replay scorecard (informational for staging)", kind: "return" },
        { id: "m8", from: "verifier", to: "verifier", label: "Seal signed strategy package with SHA-256 digest", kind: "call" },
        { id: "m9", from: "verifier", to: "trainer", label: "Verify bind() and score() on live replay windows", kind: "call" },
        { id: "m10", from: "trainer", to: "verifier", label: "Warmup to signal without drift or missing fields", kind: "return" },
        { id: "m11", from: "verifier", to: "owner", label: "Request staging admission gate approval", kind: "call" },
        { id: "m12", from: "owner", to: "staging", label: "Approve staging profile v10 and bump revision", kind: "call", status: "changed" },
        { id: "m13", from: "staging", to: "staging", label: "Run profile check and signal admission verifier", kind: "call" },
        { id: "m14", from: "staging", to: "owner", label: "Return end-to-end replay and service verification logs", kind: "return", status: "added" },
      ],
      notes: [
        { id: "n1", message: "m1", text: "Register manifest before runs and validate schema checks." },
        { id: "n2", message: "m2", text: "Restricting to 7 base columns satisfies the packaging constraint." },
        { id: "n7", message: "m7", text: "Negative scorecards are recorded honestly and do not hide risk." },
        { id: "n11", message: "m11", text: "Approval applies strictly to staging; production remains isolated." },
        { id: "n13", message: "m13", text: "Contracted mode requires an explicit revision bump for new recipes." },
      ],
    };

    const result = buildDiagramSpec(trace, { style: "handwritten", seed: 42 });
    expect(result.ok, result.ok ? "" : JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.metadata.participants).toHaveLength(4);
    expect(result.metadata.messages).toHaveLength(14);
    expect(result.metadata.messages.filter((m) => m.from === m.to)).toHaveLength(6);
    expect(result.metadata.phases).toHaveLength(4);
    expect(result.metadata.notes).toHaveLength(5);
    expect(result.geometry).toEqual({
      ok: true,
      issues: [],
      errors: [],
      warnings: [],
    });

    // Right-rail notes clear the last-participant self-message label and all phase dividers.
    const lastSelf = result.metadata.messages.find((m) => m.id === "m13")!;
    for (const note of result.metadata.notes) {
      expect(note.bounds.left).toBeGreaterThan(lastSelf.labelBounds.right);
      for (const phase of result.metadata.phases!) {
        expect(note.bounds.left).toBeGreaterThan(phase.bounds.right);
      }
    }

    // Build emits LOW_READABILITY_SCALE warning measuring actual 13px messages and 12px notes at 1280px.
    const buildWarning = result.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
    expect(buildWarning).toBeDefined();
    expect(buildWarning?.severity).toBe("warning");
    expect(buildWarning?.path).toBe("$");
    expect(buildWarning?.message).toContain("1280px");
    expect(buildWarning?.message).toContain("message labels");
    expect(buildWarning?.message).toContain("note text");
    expect(buildWarning?.hint).toMatch(/reading zoom/i);
    expect(buildWarning?.hint).toMatch(/fixed width/i);

    const open = inspectSceneQuality(result.scene);
    expect(open.metrics.effectiveFontAtTargetWidth).toBe(12);
    expect(open.findings.some(f => f.code === "EFFECTIVE_READABILITY_FLOOR")).toBe(false);

    // General quality check measures actual 13px messages and 12px notes against the fitted SVG
    // frame (not 17px headers) at 1280px and 728px, preserving metadata across toObject() and
    // toSnapshot(), while raw JSON round-trip without metadata falls back to generic behavior.
    const q1280 = inspectSceneQuality(result.scene, { targetDisplayWidth: 1280 });
    const q1280Obj = inspectSceneQuality(result.scene.toObject(), { targetDisplayWidth: 1280 });
    const q1280Snap = inspectSceneQuality(result.scene.toSnapshot(), { targetDisplayWidth: 1280 });
    const q1280Raw = inspectSceneQuality(JSON.parse(result.scene.toJson()), { targetDisplayWidth: 1280 });
    expect(q1280).toEqual(q1280Obj);
    expect(q1280).toEqual(q1280Snap);
    expect(q1280.metrics.minPrimaryFontSize).toBe(12);
    expect(q1280.metrics.effectiveFontAtTargetWidth).toBeLessThan(9.5);
    const f1280 = q1280.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(f1280?.severity).toBe("fail");
    expect(Number(f1280?.details?.effectiveMessageFont)).toBeLessThan(9.5);
    expect(Number(f1280?.details?.effectiveNoteFont)).toBeLessThan(9.5);
    const svgViewBoxWidth = Math.round(result.scene.renderHtml().artifact.pages[0].viewBox[2] * 10) / 10;
    expect(f1280?.details?.fittedWidth).toBe(svgViewBoxWidth);
    // Raw JSON round-trip drops WeakMap metadata and uses the generic primary-font contract.
    expect(q1280Raw.metrics.minPrimaryFontSize).toBeGreaterThanOrEqual(14);
    expect(q1280Raw.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.details?.fittedWidth).toBeUndefined();

    // Verify authored sequenceText metadata preserves roles and does not leak into serialized JSON.
    const firstMsgLabel = result.scene.elements.find((e) => e.id === result.metadata.messages[0].elementIds[1])!;
    const riskMsgLabel = result.scene.elements.find((e) => e.id === result.metadata.messages[1].elementIds[1])!;
    const firstNoteText = result.scene.elements.find((e) => e.id === result.metadata.notes[0].elementIds[1])!;
    expect(getElementMeta(firstMsgLabel)).toMatchObject({ role: "default", sequenceText: "message" });
    expect(getElementMeta(riskMsgLabel)).toMatchObject({ role: "risk", sequenceText: "message" });
    expect(getElementMeta(firstNoteText)).toMatchObject({ role: "default", textRole: "note", sequenceText: "note" });
    const parsedElements = (JSON.parse(result.scene.toJson()) as { elements: Array<Record<string, unknown>> }).elements;
    expect(parsedElements.every((el) => !("sequenceText" in el))).toBe(true);

    const q728 = inspectSceneQuality(result.scene, { targetDisplayWidth: 728 });
    expect(q728.metrics.minPrimaryFontSize).toBe(12);
    expect(q728.metrics.effectiveFontAtTargetWidth).toBeLessThan(6);
    const f728 = q728.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(f728?.severity).toBe("fail");
    expect(Number(f728?.details?.effectiveMessageFont)).toBeLessThan(6);
    expect(Number(f728?.details?.effectiveNoteFont)).toBeLessThan(6);
  });

  it.each([
    [1280, "Signal " + "W".repeat(57) + "a"],
    [728, "Signal " + "W".repeat(26) + "i"],
  ] as const)("grades message text before rounding at %i px", (targetDisplayWidth, label) => {
    const result = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Scene",
      participants: [{ id: "a", name: "Service 0" }, { id: "b", name: "Service 1" }],
      messages: [{ id: "m", from: "b", to: "b", label }],
    });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const size = 13 * targetDisplayWidth / result.scene.renderHtml().artifact.pages[0].width;
    expect(size).toBeLessThan(9.5);
    expect(size.toFixed(1)).toBe("9.5");
    const q = inspectSceneQuality(result.scene, { targetDisplayWidth });
    expect(q.findings.find(f => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("fail");
    expect(result.diagnostics.some(d => d.code === "LOW_READABILITY_SCALE")).toBe(targetDisplayWidth === 1280);
  });

  it("grades notes below the floor even when the displayed size rounds up to 9.5 px", () => {
    const result = buildDiagramSpec({
      template: "sequence.interaction",
      title: "W".repeat(73),
      participants: [{ id: "a", name: "Service 0" }, { id: "b", name: "Service 1" }],
      messages: [
        { id: "m", from: "a", to: "b", label: "Y".repeat(45) },
        { id: "s", from: "b", to: "b", label: "Signal " + "W".repeat(31) },
      ],
      notes: [{ id: "n", message: "m", text: "Note for this message." }],
    });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const size = 12 * 1280 / result.scene.renderHtml().artifact.pages[0].width;
    expect(size).toBeLessThan(9.5);
    expect(size.toFixed(1)).toBe("9.5");
    expect(result.diagnostics.some(d => d.code === "LOW_READABILITY_SCALE")).toBe(true);
    const q = inspectSceneQuality(result.scene, { targetDisplayWidth: 1280 });
    expect(q.findings.find(f => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("fail");
  });

  it("excludes invisible shapes from the fitted sequence frame but includes visible fills", () => {
    const result = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Scene",
      participants: [{ id: "a", name: "Service 0" }, { id: "b", name: "Service 1" }],
      messages: [{ id: "m", from: "a", to: "b", label: "Ready" }],
    });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const { scene } = result;
    const width = () => scene.renderHtml().artifact.pages[0].width;
    const size = () => inspectSceneQuality(scene, { targetDisplayWidth: 728 }).metrics.effectiveFontAtTargetWidth;
    const original = width();
    const box = scene.rect(1800, 50, 100, 100, { color: "transparent" });
    scene.ellipse(2100, 50, 100, 100, { opacity: 0 });
    scene.line([[2400, 50], [2500, 50]], { color: "rgba(0, 0, 0, 0)" });
    const fillOnly = { color: "transparent", backgroundColor: "#eef2ff" };
    scene.line([[2800, 55], [2900, 75]], fillOnly);
    scene.arrow([[3000, 30], [3100, 80], [3100, 20], [3000, 30]], fillOnly);
    scene.line([[3200, 30], [3300, 80], [3300, 80], [3200, 30]], fillOnly);
    expect(width()).toBe(original);
    expect(size()).toBe(13);
    box.backgroundColor = "#eef2ff";
    expect(width()).toBeGreaterThan(1800);
    expect(size()).toBe(Number((13 * 728 / width()).toFixed(1)));
    scene.line([[2400, 30], [2500, 80], [2500, 20], [2400, 30]], fillOnly);
    expect(width()).toBeGreaterThan(2400);
    expect(size()).toBe(Number((13 * 728 / width()).toFixed(1)));
    // Translating a fill-only line must not move its endpoints across the closure tolerance.
    const outline = scene.line([[0, 50], [100, 100], [100, 20], [0.001, 50]], fillOnly);
    translate(outline, 3000, 0);
    expect(width()).toBeGreaterThan(3000);
    expect(size()).toBe(Number((13 * 728 / width()).toFixed(1)));
  });

  it("matches fitted HTML/SVG width across both sides of the 9.5px floor at 728px and 1280px", () => {
    // 1. Five-participant short call at 1280px: content width 1720px, fitted SVG width 1769px -> 9.4px (< 9.5px).
    const fiveShort = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Scene",
      participants: Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
      messages: [{ id: "m1", from: "p0", to: "p1", label: "Ready" }],
    }, { seed: 42 });
    expect(fiveShort.ok).toBe(true);
    if (!fiveShort.ok) return;
    const fiveSvgW = fiveShort.scene.renderHtml().artifact.pages[0].width;
    expect(fiveShort.diagnostics).toContainEqual(expect.objectContaining({
      severity: "warning",
      code: "LOW_READABILITY_SCALE",
      path: "$",
    }));
    const fiveQ1280 = inspectSceneQuality(fiveShort.scene, { targetDisplayWidth: 1280 });
    expect(fiveQ1280.metrics.effectiveFontAtTargetWidth).toBe(Number((13 * 1280 / fiveSvgW).toFixed(1)));
    expect(fiveQ1280.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("fail");

    // Four-participant short call stays above 9.5px at 1280px (quiet build, no readability finding).
    const fourShort = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Scene",
      participants: Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, name: `P${i}` })),
      messages: [{ id: "m1", from: "p0", to: "p1", label: "Ready" }],
    }, { seed: 42 });
    expect(fourShort.ok).toBe(true);
    if (!fourShort.ok) return;
    expect(fourShort.diagnostics).toEqual([]);
    const fourQ1280 = inspectSceneQuality(fourShort.scene, { targetDisplayWidth: 1280 });
    expect(fourQ1280.findings.some((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")).toBe(false);

    // 2. Three-participant 34-W note at 1280px: fitted SVG width 1645px -> 9.3px note (< 9.5px).
    const threeNoteBelow = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Service notification",
      participants: Array.from({ length: 3 }, (_, i) => ({
        id: `p${i}`,
        name: `Service ${"W".repeat(34)} ${i}`,
      })),
      messages: [{ id: "m", from: "p0", to: "p1", label: "Signal ready" }],
      notes: [{ id: "n", message: "m", text: "Wait for the signal." }],
    }, { seed: 42 });
    expect(threeNoteBelow.ok).toBe(true);
    if (!threeNoteBelow.ok) return;
    const noteBelowSvgW = threeNoteBelow.scene.renderHtml().artifact.pages[0].width;
    expect(threeNoteBelow.diagnostics).toContainEqual(expect.objectContaining({
      severity: "warning",
      code: "LOW_READABILITY_SCALE",
      path: "$",
    }));
    const noteBelowQ1280 = inspectSceneQuality(threeNoteBelow.scene, { targetDisplayWidth: 1280 });
    expect(noteBelowQ1280.metrics.effectiveFontAtTargetWidth).toBe(Number((12 * 1280 / noteBelowSvgW).toFixed(1)));
    expect(noteBelowQ1280.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("fail");

    // Three-participant 28-W note at 1280px stays above 9.5px (quiet build, warn quality).
    const threeNoteAbove = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Service notification",
      participants: Array.from({ length: 3 }, (_, i) => ({
        id: `p${i}`,
        name: `Service ${"W".repeat(28)} ${i}`,
      })),
      messages: [{ id: "m", from: "p0", to: "p1", label: "Signal ready" }],
      notes: [{ id: "n", message: "m", text: "Wait for the signal." }],
    }, { seed: 42 });
    expect(threeNoteAbove.ok).toBe(true);
    if (!threeNoteAbove.ok) return;
    expect(threeNoteAbove.diagnostics).toEqual([]);
    const noteAboveQ1280 = inspectSceneQuality(threeNoteAbove.scene, { targetDisplayWidth: 1280 });
    expect(noteAboveQ1280.metrics.effectiveFontAtTargetWidth).toBeGreaterThanOrEqual(9.5);
    expect(noteAboveQ1280.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("warn");

    // 3. Two-participant 47-W at 728px: fitted SVG width 1009px -> 9.4px (< 9.5px fail) vs 42-W -> 10.2px (warn).
    const twoBelow = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Service notification",
      participants: Array.from({ length: 2 }, (_, i) => ({
        id: `p${i}`,
        name: `Service ${"W".repeat(47)} ${i}`,
      })),
      messages: [{ id: "m", from: "p0", to: "p1", label: "Signal ready" }],
    }, { seed: 42 });
    expect(twoBelow.ok).toBe(true);
    if (!twoBelow.ok) return;
    const twoBelowSvgW = twoBelow.scene.renderHtml().artifact.pages[0].width;
    const twoBelowQ728 = inspectSceneQuality(twoBelow.scene, { targetDisplayWidth: 728 });
    expect(twoBelowQ728.metrics.effectiveFontAtTargetWidth).toBe(Number((13 * 728 / twoBelowSvgW).toFixed(1)));
    expect(twoBelowQ728.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("fail");

    const twoAbove = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Service notification",
      participants: Array.from({ length: 2 }, (_, i) => ({
        id: `p${i}`,
        name: `Service ${"W".repeat(42)} ${i}`,
      })),
      messages: [{ id: "m", from: "p0", to: "p1", label: "Signal ready" }],
    }, { seed: 42 });
    expect(twoAbove.ok).toBe(true);
    if (!twoAbove.ok) return;
    const twoAboveQ728 = inspectSceneQuality(twoAbove.scene, { targetDisplayWidth: 728 });
    expect(twoAboveQ728.metrics.effectiveFontAtTargetWidth).toBeGreaterThanOrEqual(9.5);
    expect(twoAboveQ728.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("warn");
  });

  it("checks actual 13px message and 12px note readability without treating diagram or phase titles as message text", () => {
    // 1. Compact 2-participant sequence stays warning-free at 1280px and passes at 728px.
    const compact = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Compact exchange",
      participants: [
        { id: "client", name: "Client" },
        { id: "api", name: "API" },
      ],
      messages: [
        { id: "m1", from: "client", to: "api", label: "Request token", kind: "call" },
        { id: "m2", from: "api", to: "client", label: "Return token", kind: "return" },
      ],
    }, { seed: 42 });
    expect(compact.ok).toBe(true);
    if (!compact.ok) return;
    expect(compact.diagnostics).toEqual([]);
    const compact1280 = inspectSceneQuality(compact.scene, { targetDisplayWidth: 1280 });
    expect(compact1280.metrics.minPrimaryFontSize).toBe(13);
    expect(compact1280.metrics.effectiveFontAtTargetWidth).toBe(13);
    expect(compact1280.findings.some((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")).toBe(false);

    // 2. Long-title 2-participant sequence with a 12px phase banner and no notes measures 13px messages,
    //    never treating the shrunk 18px diagram title, 17px participant headers, or 12px phase title as message text.
    const longTitleWithPhase = buildDiagramSpec({
      template: "sequence.interaction",
      title: `A ${"W".repeat(78)}`,
      participants: [
        { id: "left", name: "Left participant" },
        { id: "right", name: "Right participant" },
      ],
      phases: [{ id: "ph1", beforeMessage: "m1", label: "1. Handshake phase" }],
      messages: [{ id: "m1", from: "left", to: "right", label: "Send payload", kind: "call" }],
    }, { seed: 42 });
    expect(longTitleWithPhase.ok).toBe(true);
    if (!longTitleWithPhase.ok) return;
    expect(longTitleWithPhase.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE")).toBe(false);
    const titlePhase728 = inspectSceneQuality(longTitleWithPhase.scene, { targetDisplayWidth: 728 });
    expect(titlePhase728.metrics.minPrimaryFontSize).toBe(13);
    expect(titlePhase728.metrics.effectiveFontAtTargetWidth).toBeLessThan(11.5);
    const titlePhaseFinding = titlePhase728.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(titlePhaseFinding?.severity).toBe("warn");
    expect(titlePhaseFinding?.details?.effectiveMessageFont).toBe(titlePhase728.metrics.effectiveFontAtTargetWidth);
    expect(titlePhaseFinding?.details?.effectiveNoteFont).toBeUndefined();

    // 3. Wide 6-participant sequence without notes emits message-only LOW_READABILITY_SCALE at 1280px.
    const wideNoNotes = buildDiagramSpec({
      template: "sequence.interaction",
      title: "Six-participant handoff without notes",
      participants: Array.from({ length: 6 }, (_, i) => ({
        id: `p${i + 1}`,
        name: `Service participant ${i + 1}`,
      })),
      messages: [
        { id: "m1", from: "p1", to: "p2", label: "Forward request payload", kind: "call" },
        { id: "m2", from: "p2", to: "p6", label: "Commit transaction", kind: "call" },
      ],
    }, { seed: 42 });
    expect(wideNoNotes.ok).toBe(true);
    if (!wideNoNotes.ok) return;
    const wideWarning = wideNoNotes.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
    expect(wideWarning).toBeDefined();
    expect(wideWarning?.severity).toBe("warning");
    expect(wideWarning?.message).toContain("message labels scale to");
    expect(wideWarning?.message).not.toContain("note text");

    // 4. Height-limited target frame checks actual sequence message scale accurately.
    const heightLimited = inspectSceneQuality(compact.scene, {
      targetDisplayWidth: 1280,
      targetDisplayHeight: 180,
    });
    const heightFinding = heightLimited.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(heightFinding?.severity).toBe("fail");
    expect(heightFinding?.details?.limitingAxis).toBe("height");
    expect(heightFinding?.message).toContain("Sequence message labels");
  });
});

function absolutePoints(element: ElementLike): PointTuple[] {
  const originX = Number(element.x ?? 0);
  const originY = Number(element.y ?? 0);
  return (element.points as PointTuple[]).map(([dx, dy]) => [originX + dx, originY + dy]);
}

describe("sequence.interaction contacts", () => {
  const participants = [
    { id: "client", name: "Client" },
    { id: "worker", name: "Worker" },
    { id: "store", name: "Store" },
  ];
  function render(messages: SequenceInteractionSpec["messages"], phases?: SequenceInteractionSpec["phases"]) {
    const result = buildDiagramSpec({
      template: "sequence.interaction", title: "Process a request", participants, messages,
      ...(phases && { phases }),
    }, { seed: 42 });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const byId = new Map(result.scene.elements.map(element => [element.id, element]));
    const spans = result.metadata.participants.map(p => p.elementIds.map(id => byId.get(id)!)
      .filter(element => element.type === "line" && element.id !== p.lifeline.elementId));
    const rows = result.metadata.messages.map(message => {
      const [arrow, label, ...dots] = message.elementIds.map(id => byId.get(id)!);
      return { arrow, label, dots, message };
    });
    return { spans, rows };
  }

  it("keeps compact open tips, route endpoints, loop corners and labels in both directions", () => {
    const { rows, spans } = render([
      { id: "request", from: "client", to: "worker", label: "Dispatch" },
      { id: "check", from: "store", to: "store", label: "Local check" },
      { id: "reply", from: "worker", to: "client", label: "Completed", kind: "return" },
    ]);
    for (const { arrow, label, message, dots } of rows) {
      expect(arrow).toMatchObject({ type: "arrow", endArrowhead: "arrow", startArrowhead: null, roundness: null });
      expect(label.type).toBe("text");
      expect(dots).toHaveLength(0);
      const route = absolutePoints(arrow);
      expect([route[0], ...route.slice(2, -2), route.at(-1)]).toEqual(message.points);
      for (const [start, end] of [[route[0], route[1]], [route.at(-2)!, route.at(-1)!]]) {
        expect(end[1]).toBe(start[1]);
        expect(Math.abs(end[0] - start[0])).toBe(32);
      }
      if (message.from !== message.to) {
        expect((route[1][0] + route[2][0]) / 2).toBeCloseTo(message.labelBounds.centerX);
      }
    }
    expect(spans.map(parts => parts.length)).toEqual([1, 1, 1]);
    const loop = rows[1].message.points;
    expect(spans[2][0]).toMatchObject({ x: loop[0][0], y: loop[0][1] - 4, height: loop.at(-1)![1] - loop[0][1] + 8 });
  });

  it("shares nested spans and keeps separate exchanges distinct", () => {
    const { spans, rows } = render([
      { id: "start", from: "client", to: "worker", label: "Start", status: "added" },
      { id: "read", from: "worker", to: "store", label: "Read" },
      { id: "rows", from: "store", to: "worker", label: "Rows", kind: "return" },
      { id: "write", from: "worker", to: "store", label: "Write" },
      { id: "ack", from: "store", to: "worker", label: "Written", kind: "return" },
      { id: "done", from: "worker", to: "client", label: "Complete", kind: "return" },
    ]);
    expect(spans.map(parts => parts.length)).toEqual([1, 1, 2]);
    expect(spans[1][0]).toMatchObject({ strokeWidth: 6, strokeColor: rows[0].arrow.strokeColor });
    expect(getElementMeta(spans[1][0])?.role).toBe("added");
    expect(rows.every(row => !row.dots.length)).toBe(true);
  });

  it("pairs only the latest reciprocal call within the phase and gives isolated contacts filled dots", () => {
    const { rows, spans } = render([
      { id: "early", from: "client", to: "worker", label: "Prepare" },
      { id: "late", from: "worker", to: "client", label: "Late reply", kind: "return" },
      { id: "first", from: "client", to: "worker", label: "Notify", status: "risk" },
      { id: "second", from: "client", to: "worker", label: "Get state" },
      { id: "state", from: "worker", to: "client", label: "State", kind: "return" },
    ], [{ id: "next", label: "Next phase", beforeMessage: "late" }]);
    expect(spans.map(parts => parts.length)).toEqual([1, 1, 0]);
    expect(spans[0][0].y).toBe(rows[3].message.points[0][1] - 4);
    expect(rows.map(row => row.dots.length)).toEqual([2, 2, 2, 0, 0]);
    for (const { arrow, message, dots } of rows.slice(0, 3)) {
      for (const [i, dot] of dots.entries()) {
        expect(dot).toMatchObject({ type: "ellipse", width: 9, height: 9, fillStyle: "solid",
          strokeColor: arrow.strokeColor, backgroundColor: arrow.strokeColor });
        expect([Number(dot.x) + 4.5, Number(dot.y) + 4.5]).toEqual(message.points[i]);
        expect(getElementMeta(dot)?.role).toBe(getElementMeta(arrow)?.role);
      }
    }
  });
});
