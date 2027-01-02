import { describe, expect, it } from "vitest";
import { Scene } from "../../src/authoring/scene.js";
import { toHtmlDocument } from "../../src/html/index.js";

describe("authored object content", () => {
  it("keeps the object's metadata when the caller supplies a new summary", () => {
    const scene = new Scene();
    const dot = scene.ellipse(20, 20, 10, 10);
    const target = { kind: "node", id: "compare" } as const;
    scene.group([dot]).withSemanticId({
      ...target, title: "Compare trials", content: {
        code: "A-04", tags: ["replication"], summary: "Preliminary", details: "Compare **both** trials.",
        detailsFormat: "commonmark-v1",
      },
    });
    const { artifact, diagnostics } = scene.renderHtml({ details: [{ target, summary: "Final comparison" }] });
    expect(diagnostics).toEqual([]);
    expect(artifact.pages[0].objects["node:compare"]).toMatchObject({
      code: "A-04", tags: ["replication"], summary: "Final comparison",
      detailsHtml: "<p>Compare <strong>both</strong> trials.</p>",
    });
    expect(scene.renderHtml().artifact.pages[0].objects["node:compare"].summary).toBe("Preliminary");
  });

  it("rechecks links and escapes static badges even on a modified artifact", () => {
    const scene = new Scene();
    const dot = scene.ellipse(20, 20, 10, 10);
    scene.group([dot]).withSemanticId({ kind: "node", id: "trial", title: "Trial" });
    const { artifact } = scene.renderHtml();
    Object.assign(artifact.pages[0].objects["node:trial"], {
      code: "<code>", tags: ["<img src=x>"], links: [
        { href: "javascript:alert(1)", label: "Script" },
        { href: "/local/file", label: "Disk" },
        { href: "https://name:pass@example.org/", label: "Credentials" },
        { href: "https://example.org/a?x=1&y=2", label: "<Full report>" },
        { href: "#notes", label: "Notes" },
      ],
    });
    const html = toHtmlDocument(artifact, { interactive: false, initialSelection: "trial" });
    expect(html).toContain("&lt;code&gt;");
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).toContain('href="https://example.org/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer">&lt;Full report&gt;</a>');
    expect(html).toContain('<a href="#notes">Notes</a>');
    expect(html).not.toMatch(/javascript:alert|\/local\/file|name:pass|<img src=x>/);
  });
});
