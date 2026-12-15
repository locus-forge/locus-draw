# Working in Locus Draw

Draw builds editable Excalidraw scenes and images. Open [README.md](README.md)
for product entry points and [docs/index.md](docs/index.md) for the guides and
contracts. Keep JavaScript, TypeScript, packaged skill text and repository
documentation in English.

Read [the shared branch workflow](SKILL-CONTEXT.md) before creating a branch, integrating changes or removing merged branches.

Read the local operator instructions in `AGENTS.local.md` when present. In a linked
worktree, also check the primary checkout listed by `git worktree list`.

## Repository map

<navigation>
<!-- Keep this table in sync with the checkout. Locus checks each path and Git visibility. -->
<!-- locus:nav:v1:begin -->
| path | what | git |
| --- | --- | --- |
| `README.md` | Product entry points and install instructions. | tracked |
| `AGENTS.md` | This repository map and working rules. | tracked |
| `src/` | TypeScript library and CLI. | tracked |
| `skills/locus-draw/` | Installed skill, language and layout references, and source starters. | tracked |
| `docs/` | Guides, contracts and layout design. Follow [the documentation rules](docs/AGENTS.md). | tracked |
| `examples/skill-checks/` | [Example rebuild instructions](examples/skill-checks/README.md) and [ten blind authoring scenarios](examples/skill-checks/blind/README.md). | tracked |
| `examples/custom-libraries/` | [Football tactics](examples/custom-libraries/football-tactics/README.md) and [ADR-015 experiment card](examples/custom-libraries/experiment-card/README.md) custom library examples. | tracked |
| `tests/` | Regression tests, fixtures and isolated installed-package probes. | tracked |
| `assets/` | [Individual SVGs and pack manifests](assets/README.md) shipped to users. | tracked |
| `catalog-review/` | [Inputs and visual evidence](catalog-review/README.md) for the asset catalog checks. | tracked |
| `scripts/` | Asset and example regeneration, package assembly and distribution checks. | tracked |
| `.github/` | CI and repository automation. | tracked |
| `.githooks/` | Tracked pre-push Git hook (`git config core.hooksPath .githooks`). | tracked |
| `package.json` | Package identity, exports, file allowlist and commands. | tracked |
| `package-lock.json` | Locked dependencies. | tracked |
| `tsconfig.json` | TypeScript compilation settings. | tracked |
| `vitest.config.ts` | Test runner settings. | tracked |
| `SKILL-CONTEXT.md` | Branch, review, merge and cleanup rules for agents. | tracked |
| `CONTRIBUTING.md` | Contribution and integration rules. | tracked |
| `SECURITY.md` | Vulnerability reporting. | tracked |
| `LICENSE` | Repository license. | tracked |
| `.gitleaks.toml` | Secret scanning rules for source history and unpacked archives. | tracked |
| `.gitignore` | Checkout exclusions. | tracked |
| `.npmignore` | Package exclusions. | tracked |
| `locus-draw.png` | Project overview linked from the README and shipped in the package. | tracked |
| `.agents/` | Local operator skills for packing, regenerating documentation figures and the blind skill test. | local |
| `.locus/` | Local Locus configuration, registry and working notes. | local |
| `.locus-map/` | Local Locus Map diagram workspace. | local |
| `.tasks/` | Local tasks and their evidence. | local |
| `.local/` | Local working output. | local |
| `.reports/` | Local reports and comparison catalogs. | local |
| `dist/` | Compiled library and CLI. | generated |
| `build/` | Build artifacts and npm archives. | generated |
| `coverage/` | Test coverage output. | generated |
| `node_modules/` | Installed dependencies. | generated |
| `examples/out/` | Default CLI example output. | generated |
<!-- locus:nav:v1:end -->
</navigation>

## Find the code and tests

Use the action you want to change to find its owner in the source checkout.

| Action | Source | Tests |
| --- | --- | --- |
| Add a CLI command or change flags, settings or styles | `src/cli/` | `tests/cli/` |
| Transfer a PlantUML diagram, place elements on a grid or attach details | `src/plantuml-transfer/` | `tests/plantuml-transfer/` |
| Admit a v1 source, compile it or print a preview | `src/source/`, `src/cli/source.ts` | `tests/source/`, `tests/cli/` |
| Change Chromium startup, the packaged export client or file publication | `src/standalone/` | `tests/standalone/`, `tests/plantuml-transfer/build.test.ts` |
| Compose a scene in JS/TS, extend a template or change semantic redraw | `src/authoring/` | `tests/authoring/` |
| Fit card text, search bundled icons or parse CommonMark | `src/card/`, `src/assets/`, `src/markdown/` | `tests/card/`, `tests/assets/`, `tests/markdown/` |
| Build, present or inspect an application scene | `src/scene/`, `src/presentation/`, `src/geometry/` | `tests/scene/`, `tests/presentation/`, `tests/geometry/` |
| Change automatic placement or routing | `src/graph-layout/` | `tests/graph-layout/` |
| Render a Scene to self-contained HTML/SVG or update the viewer | `src/html/` | `tests/html/` |
| Verify package entry points and installed resources | `package.json`, `src/index.ts` | `tests/installed/` |

`src/bin/locus-draw.ts` is the executable entry. The npm archive runs its
compiled counterpart under `dist/bin/`. The build writes JavaScript and
declarations into `dist/` and assembles the prebuilt browser client in
`dist/standalone-client/`. In a checkout, `scripts/` holds maintainer tooling
for generation, packaging and distribution checks. `examples/skill-checks/`
holds runnable authoring examples and rebuild instructions. Shared test inputs
live in `tests/fixtures/`.

The component diagram and PlantUML build sequence show how these modules work
together. [From source to scene](docs/system-design/source-to-scene/source-to-scene.md)

## Checks

The tracked branch rules work in a fresh clone. For optional local Locus setup,
`locus init --dry-run` previews its settings, the `.locus/AGENTS.md` surface
registry and any proposed changes to Git exclusions. Keep operator settings local.

With Locus installed, start repository work with `locus context preamble`, or
use `locus context skills` to load the same preamble and the active skill guidance.

Enable the tracked pre-push hook once per clone with `git config core.hooksPath .githooks`.
It validates a clean `HEAD` with `npm run validate` (`build`, `assets:check`, `catalog:check`, and `npm test`) before pushing.
Run `npm run pack:check` after changing package paths or exports.
Use a clean consumer for installed-package checks. Follow
[CONTRIBUTING.md](CONTRIBUTING.md) for integration and release gates.

After verifying a release on npm, [notify Locus Map](CONTRIBUTING.md#notify-locus-map-after-publication)
and record delivery before closing the release.

## Type references in the installed skill

Keep [the reference index](skills/locus-draw/references/index.md) as the only root page in `references/`.
Register each type in [the shared lookup](skills/locus-draw/references/composition-types/index.md).
Use one reference page for each supported authoring route. For a type with two routes, use the same slug under `skills/locus-draw/references/diagrams-plantuml/` and
`skills/locus-draw/references/diagrams-js/`. Keep four sections in each `type-<slug>.md` in order. Use **When to use it**, **Related types**, **Minimal source** and **Limits**. Identify manual composition. Link only to technical guidance and the two runtime includes from the installed skill.

Use one authored page per topic in [Diagram examples](docs/catalog/README.md). Place the full walkthrough and build commands there. Link each variant to its exact technical reference, source, scene and preview. Keep paired facts aligned. Store each output only beside its source under `skills/locus-draw/assets/`. The checkout checks reader pages and the installed probe validates the technical path separately from packaged files.

After updating the shipped type catalog, examples or guides, regenerate the
tracked English catalog (`docs/catalog/`) with `npm run catalog:generate` and
verify it with `npm run catalog:check`. Optionally refresh the offline
comparison bundle at `.reports/catalog.html` with `npm run catalog:offline`
([comparison catalog command](examples/skill-checks/README.md#update-the-active-comparison-catalog)).
