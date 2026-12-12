import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { loadCustomPack, searchCustomPack } from "../../src/assets/customPack.js";
import { BUNDLED_ASSET_PACKS } from "../../src/assets/catalog.js";

const optional = "business health humanities science travel".split(" ")
  .map(name => `examples/custom-libraries/${name}-pack`);
const packs = [
  ...BUNDLED_ASSET_PACKS.map(name => `assets/${name}`),
  ...optional, "examples/custom-libraries/football-tactics/packs/football",
];

describe("English discovery across the shipped and optional artwork", () => {
  it.each(packs)("indexes each local file exactly once in %s", directory => {
    const pack = loadCustomPack(directory);
    const paths = readdirSync(directory, { recursive: true, encoding: "utf8" })
      .map(file => file.replaceAll("\\", "/")).filter(file => /\.(svg|png)$/i.test(file));
    const declared = pack.assets.map(item =>
      paths.includes(item.filename) ? item.filename : "svg/" + item.filename);
    expect(declared.sort()).toEqual(paths.sort());
    expect(new Set(pack.assets.map(item => item.id)).size).toBe(pack.assets.length);
    const raw = readFileSync(join(directory, "manifest.json"), "utf8");
    expect(raw).not.toMatch(/"(?:labels|descriptions|en|ru)"\s*:|\p{Script=Cyrillic}/u);
    for (const { descriptor } of pack.assets) {
      expect(descriptor.label.trim()).not.toBe("");
      expect(descriptor.description.trim()).not.toBe("");
      expect(descriptor.keywords.length).toBeGreaterThan(0);
      expect(Array.isArray(descriptor.synonyms)).toBe(true);
      expect(Array.isArray(descriptor.negative_keywords)).toBe(true);
    }
    if (directory.startsWith("assets/")) {
      const csv = readFileSync(join(directory, "manifest.csv"), "utf8");
      expect(csv.split("\n")[0]).toContain("pack,label,description,categories,domains,keywords,synonyms,negative_keywords");
      expect(csv).not.toMatch(/\.(en|ru)\b|\p{Script=Cyrillic}/u);
    }
  });

  it("accepts existing custom English fields, indexes new icons and refuses missing art without rewriting", () => {
    const dir = mkdtempSync(join(tmpdir(), "draw-icons-"));
    try {
      const file = join(dir, "manifest.json");
      const original = JSON.stringify({
        schema_version: 1, pack: "local", assets: [{
          id: "custom", filename: "custom.svg", labels: { en: "Small clock", ru: "ignored-term" },
          descriptions: { en: "Round timepiece" }, keywords: { en: ["watch"] },
          synonyms: ["dial"], negative_keywords: ["alarm"],
        }],
      });
      writeFileSync(file, original);
      expect(() => loadCustomPack(dir)).toThrow(/custom.svg/);
      writeFileSync(join(dir, "custom.svg"), readFileSync("assets/general/svg/stopwatch.svg"));
      const pack = loadCustomPack(dir);
      for (const concept of ["timepiece", "watch", "dial"]) {
        expect(searchCustomPack(concept, pack)[0]?.descriptor).toMatchObject({
          id: "custom", label: "Small clock", description: "Round timepiece",
        });
      }
      expect(searchCustomPack("ignored-term", pack)).toHaveLength(0);
      expect(searchCustomPack("watch alarm", pack)).toHaveLength(0);
      expect(readFileSync(file, "utf8")).toEqual(original);
      const legacy = JSON.parse(original);
      delete legacy.assets[0].labels.en;
      writeFileSync(file, JSON.stringify(legacy));
      expect(() => loadCustomPack(dir)).toThrow(/English value/);
      const item = legacy.assets[0];
      item.label = "Small clock";
      item.description = "Flat fallback";
      writeFileSync(file, JSON.stringify(legacy));
      expect(loadCustomPack(dir).assets[0].descriptor).toMatchObject({
        label: "Small clock", description: "Round timepiece",
      });
      item.labels.en = "Original timepiece";
      item.descriptions = { ru: "ignored-term" };
      writeFileSync(file, JSON.stringify(legacy));
      const mixed = loadCustomPack(dir);
      expect(searchCustomPack("timepiece", mixed)[0].descriptor).toMatchObject({
        label: "Original timepiece", description: "Flat fallback",
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
