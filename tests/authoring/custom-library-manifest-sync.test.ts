import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { loadLibraryManifestSync } from "../../src/cli/settings.js";

const CUSTOM_LIBRARIES_DIR = fileURLToPath(
  new URL("../../examples/custom-libraries", import.meta.url),
);

const LIBRARIES = ["experiment-card", "football-tactics", "prioritized-gantt"] as const;

/**
 * Extract top-level object literal keys passed as the final options argument
 * of calls matching `<fnName>(..., { ... })` using lightweight brace tracking
 * (no brittle AST dependency).
 */
function extractTopLevelCallOptionKeys(source: string, fnName: string): { calls: number; keys: Set<string> } {
  const keys = new Set<string>();
  let calls = 0;
  const callRe = new RegExp(`\\b${fnName}\\s*\\(`, "g");
  let match: RegExpExecArray | null;
  while ((match = callRe.exec(source)) !== null) {
    let i = match.index + match[0].length;
    let parenDepth = 1;
    let braceDepth = 0;
    let topLevelObjStart = -1;
    let inString: string | null = null;
    let escaped = false;

    while (i < source.length && parenDepth > 0) {
      const ch = source[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === inString) inString = null;
      } else if (ch === '"' || ch === "'" || ch === "`") {
        inString = ch;
      } else if (ch === "(") {
        parenDepth += 1;
      } else if (ch === ")") {
        parenDepth -= 1;
      } else if (ch === "{" && parenDepth === 1) {
        if (braceDepth === 0) topLevelObjStart = i;
        braceDepth += 1;
      } else if (ch === "}" && parenDepth === 1) {
        braceDepth -= 1;
        if (braceDepth === 0 && topLevelObjStart >= 0) {
          calls += 1;
          const objBody = source.slice(topLevelObjStart + 1, i);
          let depth = 0;
          let objStr: string | null = null;
          let objEsc = false;
          let tokenStart = 0;
          for (let j = 0; j <= objBody.length; j += 1) {
            const c = j < objBody.length ? objBody[j] : ",";
            if (objStr) {
              if (objEsc) objEsc = false;
              else if (c === "\\") objEsc = true;
              else if (c === objStr) objStr = null;
              continue;
            }
            if (c === '"' || c === "'" || c === "`") {
              objStr = c;
            } else if (c === "{" || c === "[" || c === "(") {
              depth += 1;
            } else if (c === "}" || c === "]" || c === ")") {
              depth -= 1;
            } else if (c === "," && depth === 0) {
              const entry = objBody.slice(tokenStart, j).trim();
              tokenStart = j + 1;
              if (!entry || entry.startsWith("//") || entry.startsWith("...")) continue;
              const keyMatch = /^([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(entry);
              if (keyMatch) keys.add(keyMatch[1]);
            }
          }
          topLevelObjStart = -1;
        }
      }
      i += 1;
    }
  }
  return { calls, keys };
}

/**
 * Extract identifier names from an inline `{ a?, b?, c }` type string.
 */
function extractTypeObjectKeys(typeText: string | undefined): string[] {
  if (!typeText) return [];
  const inner = /\{([^}]+)\}/.exec(typeText);
  if (!inner) return [];
  return inner[1]
    .split(",")
    .map((part) => part.trim().replace(/\?$/, ""))
    .filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
}

/**
 * Extract destructured top-level option keys from an exported function's
 * `const { ... } = options;` block (lightweight regex, no brittle AST parser).
 */
function extractDestructuredOptionKeys(source: string, fnName: string): string[] {
  const fnRe = new RegExp(`export\\s+function\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{[\\s\\S]*?const\\s*\\{([\\s\\S]*?)\\}\\s*=\\s*options\\s*;`);
  const match = fnRe.exec(source);
  if (!match) return [];
  const keys: string[] = [];
  for (const line of match[1].split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("//")) continue;
    const keyMatch = /^([A-Za-z_$][\w$]*)\s*(?:=|:|,|$)/.exec(trimmed);
    if (keyMatch) keys.push(keyMatch[1]);
  }
  return keys;
}

describe("Custom library manifest sync & drift verification", () => {
  it("resolves every manifest component export as callable and every theme export as a non-null object", async () => {
    for (const libName of LIBRARIES) {
      const libDir = join(CUSTOM_LIBRARIES_DIR, libName);
      const manifest = loadLibraryManifestSync(libDir);
      expect(manifest.schemaVersion).toBe(1);
      expect(manifest.name).toBe(libName);
      expect(manifest.components.length).toBeGreaterThan(0);
      expect(manifest.themes.length).toBeGreaterThan(0);

      for (const theme of manifest.themes) {
        const mod = await import(pathToFileURL(theme.modulePath).href);
        const exported = mod[theme.export];
        expect(exported, `${libName} theme "${theme.export}" missing from ${theme.module}`).toBeDefined();
        expect(typeof exported).toBe("object");
        expect(exported).not.toBeNull();
        expect(Object.isFrozen(exported)).toBe(true);
      }

      for (const comp of manifest.components) {
        expect(comp.summary.trim().length, `${libName}.${comp.name} requires a non-empty summary`).toBeGreaterThan(0);
        const mod = await import(pathToFileURL(comp.modulePath).href);
        const exported = mod[comp.export];
        expect(typeof exported, `${libName} component "${comp.export}" in ${comp.module} must be callable`).toBe(
          "function",
        );

        if (comp.kind === "composite") {
          expect(comp.summary).toContain(`${comp.name}(scene, spec, options)`);
          const propNames = (comp.props ?? []).map((p) => p.name);
          expect(propNames).toEqual(["spec", "options"]);
        }
      }
    }
  });

  it("keeps football-tactics SKILL.md signatures and pressing-433.mjs options aligned with library.json", () => {
    const libDir = join(CUSTOM_LIBRARIES_DIR, "football-tactics");
    const manifest = loadLibraryManifestSync(libDir);
    const skillText = readFileSync(join(libDir, "SKILL.md"), "utf8");
    const exampleText = readFileSync(join(libDir, "examples", "pressing-433.mjs"), "utf8");

    const propsByComponent = new Map(
      manifest.components.map((c) => [c.name, new Set((c.props ?? []).map((p) => p.name))]),
    );

    // 1. Check inline `{ a, b, c }` signatures in SKILL.md (must match at least 3 components)
    const sigRe = /`([A-Za-z_$][\w$]*)\([^`]*\{([^}]+)\}[^`]*\)`/g;
    let matchedSignatures = 0;
    for (const match of skillText.matchAll(sigRe)) {
      const [, compName, rawProps] = match;
      const declared = propsByComponent.get(compName);
      expect(declared, `football-tactics SKILL.md references unknown component "${compName}"`).toBeDefined();
      matchedSignatures += 1;
      for (const prop of rawProps.split(",").map((s) => s.trim()).filter(Boolean)) {
        expect(
          declared!.has(prop),
          `football-tactics SKILL.md prop "${compName}.${prop}" is missing from library.json`,
        ).toBe(true);
      }
    }
    expect(matchedSignatures).toBeGreaterThanOrEqual(3);

    // 2. Check top-level option keys passed in pressing-433.mjs for all 4 components
    for (const compName of ["drawPitch", "playerCard", "tacticNoteCard", "passLink"]) {
      const declared = propsByComponent.get(compName)!;
      const { calls, keys } = extractTopLevelCallOptionKeys(exampleText, compName);
      expect(calls, `Expected at least one ${compName}(..., { ... }) call in pressing-433.mjs`).toBeGreaterThan(0);
      expect(keys.size).toBeGreaterThan(0);
      for (const key of keys) {
        expect(
          declared.has(key),
          `football-tactics example prop "${compName}.${key}" is missing from library.json`,
        ).toBe(true);
      }
    }

    // 3. Implementation-side destructured options in cards.mjs and connectors.mjs must match library.json
    const cardsSource = readFileSync(join(libDir, "components", "cards.mjs"), "utf8");
    const connectorsSource = readFileSync(join(libDir, "components", "connectors.mjs"), "utf8");
    const implChecks: Array<[string, string]> = [
      ["drawPitch", cardsSource],
      ["playerCard", cardsSource],
      ["tacticNoteCard", cardsSource],
      ["passLink", connectorsSource],
    ];
    for (const [compName, source] of implChecks) {
      const declared = propsByComponent.get(compName)!;
      const implKeys = extractDestructuredOptionKeys(source, compName);
      expect(implKeys.length, `Expected destructured options in ${compName}`).toBeGreaterThan(0);
      for (const key of implKeys) {
        expect(
          declared.has(key),
          `football-tactics implementation prop "${compName}.${key}" is missing from library.json`,
        ).toBe(true);
      }
    }
  });

  it("keeps experiment-card props.<ident>, SKILL.md metadata, STATUS_ALIASES, and composite options aligned with library.json", async () => {
    const libDir = join(CUSTOM_LIBRARIES_DIR, "experiment-card");
    const manifest = loadLibraryManifestSync(libDir);
    const skillText = readFileSync(join(libDir, "SKILL.md"), "utf8");
    const cardSource = readFileSync(join(libDir, "components", "experimentCard.mjs"), "utf8");
    const compSource = readFileSync(join(libDir, "components", "experimentComparison.mjs"), "utf8");
    const exampleSource = readFileSync(join(libDir, "examples", "ablation-comparison.mjs"), "utf8");
    const { STATUS_ALIASES } = await import(
      pathToFileURL(join(libDir, "themes", "research.mjs")).href
    );

    const cardComp = manifest.components.find((c) => c.name === "experimentCard")!;
    const compComp = manifest.components.find((c) => c.name === "experimentComparison")!;
    expect(cardComp).toBeDefined();
    expect(compComp).toBeDefined();

    const cardProps = new Set((cardComp.props ?? []).map((p) => p.name));

    // 1. Every `props.<ident>` accessed in experimentCard.mjs must be declared in library.json
    const propAccesses = new Set(
      [...cardSource.matchAll(/\bprops\.([A-Za-z_$][\w$]*)\b/g)].map((m) => m[1]),
    );
    expect(propAccesses.size).toBeGreaterThanOrEqual(15);
    for (const propName of propAccesses) {
      expect(
        cardProps.has(propName),
        `experimentCard.mjs accesses props.${propName}, which is missing from library.json`,
      ).toBe(true);
    }

    // 2. SKILL.md metadata props documented for experimentCard must exist in library.json
    const metaMatch = /optional semantic HTML metadata \(([^)]+)\)/.exec(skillText);
    expect(metaMatch, "Expected experimentCard metadata prop list in experiment-card/SKILL.md").toBeTruthy();
    const skillMetaProps = [...metaMatch![1].matchAll(/`([A-Za-z_$][\w$]*)`/g)].map((m) => m[1]);
    expect(skillMetaProps.length).toBeGreaterThanOrEqual(4);
    for (const prop of skillMetaProps) {
      expect(cardProps.has(prop), `experiment-card SKILL.md prop "${prop}" missing from library.json`).toBe(true);
    }

    // 3. Every STATUS_ALIASES key must be documented in both SKILL.md and library.json status description
    const aliasKeys = Object.keys(STATUS_ALIASES);
    expect(aliasKeys).toHaveLength(6);
    const statusProp = (cardComp.props ?? []).find((p) => p.name === "status");
    expect(statusProp?.description).toBeTruthy();
    for (const alias of aliasKeys) {
      expect(skillText, `Missing STATUS_ALIASES key "${alias}" in experiment-card/SKILL.md`).toContain(`\`${alias}\``);
      expect(
        statusProp!.description,
        `Missing STATUS_ALIASES key "${alias}" in experiment-card/library.json status description`,
      ).toContain(alias);
    }

    // 4. Composite options declared in library.json must match real options.<key> reads in experimentComparison.mjs
    const optionsProp = (compComp.props ?? []).find((p) => p.name === "options");
    const declaredOptionKeys = extractTypeObjectKeys(optionsProp?.type);
    expect(declaredOptionKeys.length).toBeGreaterThanOrEqual(10);
    for (const optKey of declaredOptionKeys) {
      expect(
        compSource.includes(`options.${optKey}`),
        `experimentComparison library.json documents option "${optKey}" not read in experimentComparison.mjs`,
      ).toBe(true);
    }

    // 5. Options passed to experimentComparison in ablation-comparison.mjs must be documented in library.json
    const { calls, keys } = extractTopLevelCallOptionKeys(exampleSource, "experimentComparison");
    expect(calls).toBeGreaterThanOrEqual(1);
    expect(keys.size).toBeGreaterThan(0);
    const declaredOptionSet = new Set(declaredOptionKeys);
    for (const key of keys) {
      expect(
        declaredOptionSet.has(key),
        `ablation-comparison.mjs passes option "${key}" to experimentComparison, missing from library.json`,
      ).toBe(true);
    }
  });

  it("keeps prioritized-gantt SKILL.md and composite options contract aligned with library.json", () => {
    const libDir = join(CUSTOM_LIBRARIES_DIR, "prioritized-gantt");
    const manifest = loadLibraryManifestSync(libDir);
    const skillText = readFileSync(join(libDir, "SKILL.md"), "utf8");
    const ganttSource = readFileSync(join(libDir, "components", "gantt.mjs"), "utf8");
    const exampleSource = readFileSync(join(libDir, "examples", "platform-release-gantt.mjs"), "utf8");

    // 1. Every component mentioned in SKILL.md must exist in library.json
    for (const compName of [
      "prioritizedGantt",
      "ganttSwimlane",
      "ganttTaskBar",
      "ganttMilestone",
      "ganttDependency",
    ]) {
      expect(skillText).toContain(`\`${compName}(`);
      expect(manifest.components.some((c) => c.name === compName)).toBe(true);
    }

    // 2. ganttTaskBar declares author-facing height and progressLabel alongside core SKILL.md props
    const taskBar = manifest.components.find((c) => c.name === "ganttTaskBar")!;
    const taskBarProps = new Set((taskBar.props ?? []).map((p) => p.name));
    for (const prop of ["title", "width", "height", "done", "total", "progress", "progressLabel", "parentId"]) {
      expect(taskBarProps.has(prop), `ganttTaskBar missing prop "${prop}" in library.json`).toBe(true);
    }

    // 3. prioritizedGantt options documented in library.json must all be read in components/gantt.mjs
    const ganttComp = manifest.components.find((c) => c.name === "prioritizedGantt")!;
    const optionsProp = (ganttComp.props ?? []).find((p) => p.name === "options");
    const declaredOptionKeys = extractTypeObjectKeys(optionsProp?.type);
    expect(declaredOptionKeys.length).toBeGreaterThanOrEqual(8);
    for (const optKey of declaredOptionKeys) {
      expect(
        ganttSource.includes(`options.${optKey}`),
        `prioritizedGantt library.json documents option "${optKey}" not read in components/gantt.mjs`,
      ).toBe(true);
    }

    // 4. Implementation-side destructured options on Gantt primitives (excluding explicit low-level style overrides)
    const internalOverridesByComponent: Record<string, Set<string>> = {
      ganttTaskBar: new Set(["role", "strokeColor", "fillColor", "breadcrumb", "kindLabel"]),
      ganttMilestone: new Set(["maxLabelWidth", "color", "fillColor", "role", "breadcrumb", "kindLabel"]),
      ganttDependency: new Set(["kindLabel"]),
      ganttSwimlane: new Set(["summary", "trackHeight", "bodyPaddingY", "gutterWidth", "role", "breadcrumb", "statusLabel"]),
    };
    for (const [compName, allowedInternal] of Object.entries(internalOverridesByComponent)) {
      const comp = manifest.components.find((c) => c.name === compName)!;
      const declared = new Set((comp.props ?? []).map((p) => p.name));
      const implKeys = extractDestructuredOptionKeys(ganttSource, compName);
      expect(implKeys.length, `Expected destructured options in ${compName}`).toBeGreaterThan(0);
      for (const key of implKeys) {
        if (allowedInternal.has(key)) continue;
        expect(
          declared.has(key),
          `prioritized-gantt implementation prop "${compName}.${key}" is missing from library.json`,
        ).toBe(true);
      }
    }

    // 5. Primary example calls prioritizedGantt(scene, { ... })
    expect(exampleSource).toMatch(/\bprioritizedGantt\s*\(\s*scene\s*,/);
  });
});
