import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const skill = join(import.meta.dirname, "../../skills/locus-draw");
const referencesRoot = join(skill, "references");
const read = (path: string) => readFileSync(join(skill, path), "utf8").replaceAll("\r\n", "\n");

describe("choosing an explanation in the Draw skill", () => {
  it("offers the explanation before type lookup and keeps the direct route", () => {
    const main = read("SKILL.md");
    const guide = read("references/explanations/index.md");
    expect(main).toContain("(references/index.md)");
    expect(main).toContain("(references/setup/icon-catalog.md)");
    const entry = main.indexOf("(references/explanations/index.md)");
    expect(entry).toBeGreaterThan(-1);
    expect(main.indexOf("(references/composition-types/index.md)")).toBeGreaterThan(entry);
    expect(guide).toContain("(../composition-types/index.md)");
    for (const [path, target] of [
      ["references/composition-types/view-conventions.md", "../diagrams-js/dependency-and-sequence.md#one-dependency-two-calls"],
      ["references/diagrams-js/authoring.md", "dependency-and-sequence.md#one-dependency-two-calls"],
    ]) {
      expect(read(path)).toContain(`(${target})`);
    }
  });

  it("keeps type choice and reader checks reachable in the compact procedure", () => {
    const main = read("SKILL.md");
    expect([...main].length).toBeLessThanOrEqual(8000);
    const body = main.split("\n---\n")[1];
    expect(body.split("\n").filter(line => [...line].length > 200)).toEqual([]);
    const steps = main.split("## Instructions\n")[1].split(/^\d+\. \*\*/m).slice(1);
    expect(steps).toHaveLength(5);
    expect(steps[0]).toContain("(references/explanations/index.md)");
    expect(steps[1]).toContain("(references/explanations/output-formats.md#presentation-slide)");
    expect(steps[1]).toContain("(references/composition-types/view-conventions.md)");
    for (const route of ["composition-types/craft-flowchart", "diagrams-js/layout"]) {
      expect(read(`references/${route}.md`)).toContain("view-conventions.md#choose-the-reading-axis");
    }
    expect(read("references/composition-types/view-conventions.md")).toContain("## Choose the reading axis");
    expect(steps[4]).toContain("(references/composition-types/reader-checks.md)");
    for (const step of steps) {
      expect(step).toMatch(/\*\*Result\*\*[\s\S]*\*\*Next\*\*/);
    }
  });

  it("routes C4 by scope while keeping general class and sequence requests independent", () => {
    const entry = read("SKILL.md");
    const lookup = read("references/composition-types/index.md");
    const review = read("references/composition-types/c4-review.md");
    const checks = read("references/composition-types/reader-checks.md");
    expect(entry).toContain("(references/composition-types/c4-review.md)");
    expect(entry).toContain("(references/diagrams-js/type-sequence.md)");
    expect(lookup).toContain("(c4-review.md)");
    expect(checks).toContain("(c4-review.md#review-the-export)");
    for (const slug of ["c4-context", "c4-container", "c4-component", "uml-class", "sequence"]) {
      expect(review).toContain(`(../diagrams-js/type-${slug}.md)`);
    }
    for (const page of ["introduction#common-diagramming-problems", "ai", "diagrams/checklist",
      "diagrams/notation", "diagrams/code", "diagrams/dynamic"]) {
      expect(review).toContain(`https://c4model.com/${page}`);
    }
    expect(review).toContain("Simon Brown");
    expect(review).toContain("https://creativecommons.org/licenses/by/4.0/");
    expect(read("references/diagrams-js/type-uml-class.md")).toMatch(/one named component/);
    expect(read("references/diagrams-js/type-sequence.md")).toContain("(type-swimlane.md)");
  });

  it("groups every reference under the single index and links the JavaScript authoring guides", () => {
    const entries = readdirSync(referencesRoot, { withFileTypes: true });
    expect(entries.filter(entry => entry.isFile()).map(entry => entry.name)).toEqual(["index.md"]);
    const index = read("references/index.md");
    for (const entry of entries.filter(entry => entry.isDirectory())) {
      expect(index).toContain(`(${entry.name}/`);
    }
    for (const page of ["authoring", "layout", "style", "checks"]) {
      expect(index).toContain(`(diagrams-js/${page}.md)`);
      expect(read(`references/diagrams-js/${page}.md`)).toMatch(/^# /);
    }
  });

  it.each([
    ["reader-questions", 9],
    ["output-formats", 5],
    ["visual-forms", 8],
  ] as const)("keeps %s prompts reusable outside the illustrated domain", (name, count) => {
    const guide = read("references/explanations/index.md");
    expect(guide).toContain(`(${name}.md)`);
    const entries = read(`references/explanations/${name}.md`).split(/^## /m).slice(1);
    expect(entries).toHaveLength(count);
    for (const entry of entries) {
      const heading = entry.split("\n")[0];
      const blocks = [...entry.matchAll(/^```text\n([\s\S]*?)\n```$/gm)].map(match => match[1]);
      expect(blocks, heading).toHaveLength(2);
      const [prompt, example] = blocks;
      expect(prompt, heading).toMatch(/\[[^\]]+\]/);
      expect(prompt, heading).not.toMatch(/\b(?:A3|seat|kiosk|inventory|booking|reservation|library|Locus Map)\b/i);
      expect(example, heading).not.toMatch(/\[[^\]]+\]/);
      expect(entry, heading).toMatch(/\*\*Title pattern\*\* .*\[[^\]]+\]/);
      expect(entry, heading).toContain("**Check**");
    }
  });

  it("allows a static overview and detail to share one subject", () => {
    const composite = read("references/explanations/visual-forms.md").split("## Composite diagram\n")[1];
    const prompt = composite.split("```text\n")[1].split("\n```")[0];
    const request = prompt
      .replace("[subject]", "a print service")
      .replace("[constituent views]", "a system context and a static container detail")
      .replace("[shared identities]", "the print service ID")
      .replace("[relationship between views]", "which system the detail expands");
    expect(request).toContain("which system the detail expands");
    expect(request).not.toMatch(/\[|\b(?:event|timeline|message|scenario|trace|sequence)\b/i);
  });

  it("links the same callout technique from slides, wireframes and anatomy", () => {
    for (const [page, heading] of [
      ["output-formats", "Presentation slide"],
      ["visual-forms", "UI wireframe"],
      ["reader-questions", "Object anatomy"],
    ]) {
      const section = read(`references/explanations/${page}.md`).split(`## ${heading}\n`)[1].split("\n## ")[0];
      expect(section).toContain("(../diagrams-js/callouts.md#callouts-and-leader-lines)");
    }
    const technique = read("references/diagrams-js/callouts.md").split("## Callouts and leader lines\n")[1].split("\n## ")[0];
    expect(technique).toContain("(type-file-tree.md)");
    expect(technique).toContain("(#windowed-walkthrough-with-numbered-badges)");
  });
});
