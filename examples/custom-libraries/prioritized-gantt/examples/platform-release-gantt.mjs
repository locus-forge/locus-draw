import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Scene } from "@locus-forge/locus-draw";
import { prioritizedGantt } from "../components/gantt.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export function buildPlatformReleaseGantt(options = {}) {
  const scene = new Scene({
    target: options.target ?? "t3-html",
    seed: options.seed ?? 2026,
  });

  const result = prioritizedGantt(scene, {
    title: "Q4 Platform Release Roadmap",
    subtitle: "Prioritized swimlanes (P0–P2) · double-click any lane header or use Fold to collapse",
    columns: ["W1", "W2", "W3", "W4", "W5", "W6"],
    todayAt: 2.6,
    todayLabel: "Now",
    lanes: [
      {
        id: "lane-p0",
        priority: "P0",
        title: "Critical Path · Viewer & Runtime",
        trackLabels: ["HTML Viewer", "Layout Engine"],
        details:
          "Release blockers required before the **Beta Cut** gate. Two parallel tracks run through Weeks 1–4.",
        sources: ["src/html/viewerScript.ts", "src/html/reflow.ts"],
        tasks: [
          {
            id: "t-split-viewer",
            title: "Split-Right Inspector",
            stream: "HTML Viewer",
            track: 0,
            start: 0,
            end: 2.0,
            done: 5,
            total: 5,
            status: "done",
            details:
              "Delivered `split-right` layout, `locale`, `headerMeta`, and structured drawer badges in PR #44.",
            sources: ["src/html/package.ts", "src/html/styles.ts"],
          },
          {
            id: "t-fold-reflow",
            title: "Vertical Fold Reflow",
            stream: "HTML Viewer",
            track: 0,
            start: 2.1,
            end: 4.0,
            done: 4,
            total: 5,
            status: "active",
            details:
              "Compacts collapsed `.ld-folded` subtrees, shortens spanning guides/gridlines, and restores exact `viewBox` on expand.",
            sources: ["src/html/reflow.ts", "src/html/viewerScript.ts"],
          },
          {
            id: "t-router-guard",
            title: "Orthogonal Router Guard",
            stream: "Layout Engine",
            track: 1,
            start: 0.6,
            end: 3.1,
            done: 2,
            total: 5,
            status: "risk",
            details:
              "Prevents cross-lane obstacle clipping when dense swimlanes trigger detour re-routing. **Risk:** 3 edge cases open.",
            sources: ["src/authoring/layout.ts"],
          },
        ],
        milestones: [
          {
            id: "ms-beta-cut",
            title: "Beta Cut",
            track: 0,
            at: 4.6,
            statusLabel: "Go / No-Go",
            details:
              "Freeze P0 HTML viewer contracts and run full cross-platform visual QA before opening beta.",
            sources: ["CONTRIBUTING.md"],
          },
        ],
      },
      {
        id: "lane-p1",
        priority: "P1",
        title: "Core Libraries & Catalog",
        trackLabels: ["Gantt Library", "Docs Catalog"],
        details:
          "Portable `library.json` v1 templates and auto-generated catalog verification.",
        sources: ["docs/contracts/library/library.md"],
        tasks: [
          {
            id: "t-gantt-lib",
            title: "Prioritized Gantt Kit",
            stream: "Gantt Library",
            track: 0,
            start: 2.2,
            end: 4.2,
            done: 3,
            total: 5,
            status: "active",
            details:
              "Pure-JS `ganttTaskBar`, `ganttMilestone`, `ganttDependency`, and `ganttSwimlane` components with zero plugin runtime.",
            sources: ["examples/custom-libraries/prioritized-gantt/components/gantt.mjs"],
          },
          {
            id: "t-catalog-sync",
            title: "Catalog Schema Sync",
            stream: "Docs Catalog",
            track: 1,
            start: 3.0,
            end: 4.65,
            done: 1,
            total: 4,
            status: "active",
            details:
              "Auto-discover new libraries under `examples/custom-libraries/` and verify byte-identical catalog builds.",
            sources: ["scripts/skill-catalog/catalog-lib.mjs"],
          },
        ],
        milestones: [
          {
            id: "ms-rc-tag",
            title: "RC Sign-off",
            track: 0,
            at: 4.9,
            labelSide: "right",
            statusLabel: "Release Gate",
            details: "Verify `npm run release:check`, `catalog:check`, and consumer tarball smoke test.",
            sources: ["package.json"],
          },
        ],
      },
      {
        id: "lane-p2",
        priority: "P2",
        title: "Polish, Dark QA & Packaging",
        trackLabels: ["Visual QA"],
        details:
          "Final visual polish, accessibility keyboard audit, and npm release candidate packaging.",
        tasks: [
          {
            id: "t-theme-qa",
            title: "Light & Dark Theme QA",
            stream: "Visual QA",
            track: 0,
            start: 2.9,
            end: 4.7,
            done: 0,
            total: 3,
            status: "planned",
            details:
              "Verify contrast, progress fills, and collapsed/expanded states across `t3-adaptive` dark and light appearances.",
            sources: ["src/html/color.ts"],
          },
          {
            id: "t-ga-pack",
            title: "GA Tarball",
            stream: "Visual QA",
            track: 0,
            start: 4.85,
            end: 6.0,
            done: 0,
            total: 2,
            status: "planned",
            details: "Publish verified npm package after maintainer sign-off.",
            sources: ["scripts/pack-npm.mjs"],
          },
        ],
      },
    ],
    dependencies: [
      {
        id: "dep-split-to-reflow",
        from: "t-split-viewer",
        to: "t-fold-reflow",
        kind: "handoff",
        details: "Vertical reflow builds directly on the merged PR #44 split-right viewer.",
      },
      {
        id: "dep-reflow-to-beta",
        from: "t-fold-reflow",
        to: "ms-beta-cut",
        kind: "blocking",
        details: "Beta Cut requires deterministic, reversible vertical reflow.",
      },
      {
        id: "dep-router-to-beta",
        from: "t-router-guard",
        to: "ms-beta-cut",
        kind: "blocking",
        fromSide: "right",
        toSide: "bottom",
        details: "Router obstacle guards must clear before Beta Cut.",
      },
      {
        id: "dep-reflow-to-gantt",
        from: "t-fold-reflow",
        to: "t-gantt-lib",
        kind: "handoff",
        fromSide: "bottom",
        toSide: "top",
        details: "Gantt swimlanes rely on vertical fold reflow for gap-free lane collapsing.",
      },
      {
        id: "dep-gantt-to-rc",
        from: "t-gantt-lib",
        to: "ms-rc-tag",
        kind: "blocking",
        details: "Prioritized Gantt library must pass contract and catalog checks before RC.",
      },
      {
        id: "dep-rc-to-ga",
        from: "ms-rc-tag",
        to: "t-ga-pack",
        kind: "blocking",
        fromSide: "bottom",
        toSide: "top",
        details: "RC Sign-off gates final GA tarball creation.",
      },
    ],
  });

  return { scene, result };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outArg = process.argv[2] ?? join(here, "..", "out", "platform-release-gantt");
  const { scene, result } = buildPlatformReleaseGantt();
  const html = result.toHtml({
    target: "standalone",
    layout: "split-right",
    initialSelection: "t-fold-reflow",
    headerMeta: "prioritized-gantt · Q4 roadmap",
  });

  if (outArg.endsWith(".html")) {
    mkdirSync(dirname(resolve(outArg)), { recursive: true });
    writeFileSync(outArg, html, "utf8");
    console.log(`Wrote HTML: ${resolve(outArg)}`);
  } else if (outArg.endsWith(".excalidraw")) {
    scene.write(outArg);
    console.log(`Wrote scene: ${resolve(outArg)}`);
  } else {
    mkdirSync(outArg, { recursive: true });
    const scenePath = join(outArg, "platform-release-gantt.excalidraw");
    const htmlPath = join(outArg, "platform-release-gantt.html");
    scene.write(scenePath);
    writeFileSync(htmlPath, html, "utf8");
    console.log(`Wrote scene: ${resolve(scenePath)}`);
    console.log(`Wrote HTML:  ${resolve(htmlPath)}`);
  }
}
