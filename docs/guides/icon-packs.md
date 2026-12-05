---
title: Bundled icon packs
type: overview
status: active
updated: "2026-12-04T18:31:16Z"
source_commit: "4af2d4deb3eb"
update_event: "sync"
context: "changes=M files=5"
description: "Describes core and trading SVGs, discovery commands and registry integration."
---

# Bundled icon packs

Bundled SVG assets ship as npm package data in four physical packs (268 icons total), with direct 1:1 `pack === folder === CLI --pack` naming:

- `core` (default, 76 icons) — AI agents, data pipelines, and 24-unit architecture outlines (`arch_*`).
- `trading` (64 icons) — markets, order books, positions, derivatives, and risk.
- `general` (64 icons) — monochrome `currentColor` icons across `people-roles` (16), `study-knowledge` (16), `process-decisions` (16), and `time-status-tools` (16).
- `tech` (64 icons) — monochrome `currentColor` icons across `hardware-os` (16), `data-structures-algo` (16), `backend-cloud-net` (16), and `devtools-security` (16).

Optional domain packs (`science`, `humanities`, `business`, `health`, `travel`, and `football`) live under `examples/custom-libraries/` and load through `assetPacks` without bloating the core npm package.

After the package is installed, do not guess the physical path. Use the CLI or the TypeScript registry.

## Progressive-disclosure CLI workflow

For humans and AI agents, discover icons in small, bounded batches instead of dumping entire catalogs:

```bash
# 1. Inspect available packs (1-line summary: pack, count, source, purpose)
locus-draw assets packs

# 2. Inspect groups inside one pack
locus-draw assets --pack general groups
locus-draw assets --pack tech groups

# 3. Browse one group or page through a pack with --limit / --offset
locus-draw assets --pack general list --group people-roles --limit 16 --offset 0
locus-draw assets --pack tech list --group backend-cloud-net --limit 16 --offset 0

# 4. Search across packs or narrow by --pack and --group (compact 1-line hits)
locus-draw assets search "human approval step" --limit 5
locus-draw assets search "database" --pack tech --group backend-cloud-net --limit 5
locus-draw assets search "order book" --pack trading --lang ru --explain

# 5. Inspect full metadata or export a bundled pack
locus-draw assets show robot_agent
locus-draw assets --pack tech show cpu-chip
locus-draw assets export ./asset-catalog
locus-draw assets --pack general export ./general-catalog
```

`export` copies:

- canonical v2 `manifest.json`
- compatible-prefix extended `manifest.csv`
- `PROVENANCE.md`
- `svg/*.svg`

Use export when a human or agent needs to inspect the actual SVG files.
The raw manifest is the v2 descriptor envelope. JavaScript callers that need
the normalized legacy item array should use `bundledManifest()`.

`search` is discovery, not placement. With no `--pack`, it searches all bundled
and configured packs; repeat `--pack` or pass `--group` to constrain discovery.
Human output defaults to compact English lines (`<pack>:<id> [<group>] — Label: description`).
Pass `--lang ru` for Russian labels/descriptions and `--explain` to print per-token
scoring witnesses. `--json` returns `{result, descriptor}` pairs. `list` defaults to
16 items per page in human mode (`--limit` / `--offset` paginate both human and JSON output),
and group matching normalizes kebab-case and snake_case (`people-roles` and `people_roles`
match identically). Existing exact commands keep their single-pack `core` default.

## TypeScript

```ts
import { AssetRegistry } from "@locus-forge/locus-draw";
import {
  getAssetDescriptor,
  searchAssets,
} from "@locus-forge/locus-draw/assets";

const core = AssetRegistry.bundled();          // pack="core" by default
const trading = AssetRegistry.bundled("trading");
const general = AssetRegistry.bundled("general");
const tech = AssetRegistry.bundled("tech");

const groups = general.groups();
const assetIds = tech.ids();
const robot = core.resolve("robot_agent");
const bull = trading.resolve("bull");
const cpu = tech.resolve("cpu-chip");

const suggestions = searchAssets("load balancer", {
  packs: ["tech"],
  group: "backend-cloud-net",
  limit: 5,
});
const selected = suggestions[0]; // inspect before choosing
const descriptor = getAssetDescriptor(selected.pack, selected.id);
```

All bundled SVGs authored with `currentColor` (the 12 `arch_*` outlines plus all 64 `general` and 64 `tech` monochrome icons) support monochrome tinting via `scene.placeAsset(id, x, y, size, { tint: "#1d4ed8" })` and browser `loadIconFile(id, "#1d4ed8")`.

## Description-driven selection

For weak/local models, keep selection explicit:

1. Describe the intended visual in English or Russian and request top-k
   candidates. Search is deterministic, lexical, local, and network-free; it
   does not detect language or transliterate.
2. Inspect each candidate's bilingual labels, description, score reasons, and
   pack-qualified id. A high rank is a suggestion, not validation.
3. Choose one exact canonical `{pack, id}` whose descriptor matches the intended
   meaning. Never place rank 1 automatically.
4. Resolve that exact id through `AssetRegistry.bundled(pack)` and place it.
   Validate the finished diagram after placement.

```ts
const candidates = searchAssets("audit log", {
  packs: ["core"],
  limit: 5,
});
const chosen = candidates.find(
  ({ id }) => id === "agents_audit_log_01-27",
);
if (!chosen) {
  throw new Error("Required audit-log asset was not suggested.");
}

const chosenDescriptor = getAssetDescriptor(chosen.pack, chosen.id);
const chosenRegistry = AssetRegistry.bundled(chosen.pack);
const chosenAsset = chosenRegistry.resolve(chosen.id);
```

Search via `searchAssets()` covers all four bundled catalogs (`core`, `trading`, `general`, `tech`); the CLI `locus-draw assets search` also searches configured `assetPacks`. It never reads SVG bytes, acquires an asset, places an icon, or changes the throwing, case-sensitive exact lookup contract.

## Groups

- `core` pack groups: `agents` (33), `data` (31), `arch` (12).
- `trading` pack groups: `trading` (64).
- `general` pack groups: `people-roles` (16), `study-knowledge` (16), `process-decisions` (16), `time-status-tools` (16).
- `tech` pack groups: `hardware-os` (16), `data-structures-algo` (16), `backend-cloud-net` (16), `devtools-security` (16).

When writing generic diagrams, prefer `general` for universal people/process/time/status marks, `tech` for software/hardware/cloud/devtools diagrams, and `core` for AI-agent and data-pipeline diagrams. Switch to `trading` only when the diagram is genuinely about markets, positions, derivatives, or execution.

## Common Aliases (core)

- `robot_agent` -> `agents_robot_agent_01-01`
- `llm_chat` -> `agents_llm_chat_01-02`
- `agent_planner` -> `agents_agent_planner_01-03`
- `tool_call` -> `agents_tool_call_01-04`
- `function_router` -> `agents_function_router_01-05`
- `rag_retriever` -> `agents_rag_retriever_01-06`
- `prompt_template` -> `agents_prompt_template_01-07`
- `guardrails` -> `agents_guardrails_01-24`
- `monitoring_dashboard` -> `agents_monitoring_dashboard_01-11`
- `audit_log` -> `agents_audit_log_01-27`
- `api_connector` -> `data_api_connector_02-01`
- `server_stack` -> `data_server_stack_02-02`
- `vector_database` -> `data_vector_database_02-22`
- `data_catalog` -> `data_data_catalog_02-10`

Full ids, short aliases, group/name lookup, and numeric codes are accepted:

```ts
core.resolve("agents_robot_agent_01-01");
core.resolve("robot_agent");
core.resolveGroup("agents", "robot_agent");
core.resolveIndex(1, 1);
```

When using `locus-draw assets list`, copy the exact full id or use the short
alias from the asset name. Do not invent partial ids by adding a group prefix to
the name. For example, use `labeled_dataset` or
`data_labeled_dataset_02-14`, not `data_labeled_dataset`.

## Asset discovery in scripts

Inside a generator, resolve and list ids through the registry instead of
guessing paths:

```ts
import { AssetRegistry } from "@locus-forge/locus-draw";

const core = AssetRegistry.bundled();
const trading = AssetRegistry.bundled("trading");
console.log(core.groups());                    // { agents: [...], data: [...], arch: [...] }
console.log(core.ids().slice(0, 10));
console.log(core.resolve("robot_agent").id);   // agents_robot_agent_01-01
console.log(trading.resolve("bull").id);       // trading_bull_01-03
```

`AssetRegistry` exposes `.ids()`, `.groups()`, `.resolve(...)`,
`.resolveGroup(...)`, and `.resolveIndex(...)`. It does not expose `.keys()` or
`.size`.

Numeric codes (`GG-II`) are pack-local: `01-01` in `core` is `robot_agent`; `01-01` in `trading` is `tech_chart_up`.

## Custom and external asset packs

Optional specialist packs ship under `examples/custom-libraries/` (`science-pack`, `humanities-pack`, `business-pack`, `health-pack`, `travel-pack`, and `football-tactics/packs/football`). To add these or your own project-local/personal SVG/PNG icon packs alongside `core`, `trading`, `general`, and `tech`, declare `assetPacks` or register a Locus Draw Library in `.locus/locus.draw.json` or `~/.locus-draw/settings.json` and load them with `AssetRegistry.loadPack()` or `AssetRegistry.fromConfig()`. See [Custom asset packs and domain libraries](custom-libraries.md).
