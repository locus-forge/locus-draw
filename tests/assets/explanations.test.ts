import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const skill = join(import.meta.dirname, "../../skills/locus-draw");
const read = (path: string) => readFileSync(join(skill, path), "utf8").replaceAll("\r\n", "\n");
const guide = read("references/explanations.md");

describe("choosing an explanation in the Draw skill", () => {
  it("offers the explanation before type lookup and keeps the direct route", () => {
    const main = read("SKILL.md");
    const entry = main.indexOf("(references/explanations.md)");
    expect(entry).toBeGreaterThan(-1);
    expect(main.indexOf("(references/diagram-types.md)")).toBeGreaterThan(entry);
    expect(guide).toContain("(diagram-types.md)");
    for (const name of ["views", "javascript-authoring"]) {
      expect(read(`references/${name}.md`)).toContain("(explanations.md#one-dependency-two-calls)");
    }
  });

  it.each([
    ["reader-questions", 9],
    ["output-formats", 5],
    ["visual-forms", 8],
  ] as const)("keeps %s prompts reusable outside the illustrated domain", (name, count) => {
    expect(guide).toContain(`(${name}.md)`);
    const entries = read(`references/${name}.md`).split(/^## /m).slice(1);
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
    const composite = read("references/visual-forms.md").split("## Composite diagram\n")[1];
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
      ["output-formats", "Annotated slide"],
      ["visual-forms", "UI wireframe"],
      ["reader-questions", "Object anatomy"],
    ]) {
      const section = read(`references/${page}.md`).split(`## ${heading}\n`)[1].split("\n## ")[0];
      expect(section).toContain("(common-cases.md#callouts-and-leader-lines)");
    }
    const technique = read("references/common-cases.md").split("## Callouts and leader lines\n")[1].split("\n## ")[0];
    expect(technique).toContain("(js/type-file-tree.md)");
    expect(technique).toContain("(#windowed-walkthrough-with-numbered-badges)");
  });
});
