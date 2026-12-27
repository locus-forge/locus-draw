---
title: Bundled icon packs
type: overview
status: active
updated: "2026-12-27T22:00:45Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=654"
description: "Find icons by meaning and move from search results to the matching registry."
---

# Find and reuse icons

Draw ships four packs. Six more are available in the source checkout.
[Browse all ten packs](../../assets/README.md) for sample artwork and setup.
The CLI searches built-in and configured packs. A JavaScript scene resolves
IDs from its own registry.

## Start with a known role

Keep C4 silhouettes and database cylinders when they already communicate the role.
For a regular JS card using `AssetRegistry.bundled("tech")`, place `database-sql`
or `api-plug` directly. [Common architecture IDs](../../skills/locus-draw/references/setup/icon-catalog.md#use-a-known-icon-first)
cover other frequent roles. Only search for concepts that still need a match.

## Search by role or group

Run in the project with Draw installed. Use short English concepts regardless of the language of your drawing.

```sh
npx --no-install locus-draw assets packs
npx --no-install locus-draw assets --pack tech groups
npx --no-install locus-draw assets --pack tech list --group backend-cloud-net --limit 4 --offset 0
npx --no-install locus-draw assets --pack tech list --group backend-cloud-net --limit 4 --offset 4
npx --no-install locus-draw assets search "relational data" --pack tech --limit 3
npx --no-install locus-draw assets search-many "load balancer" "database sql" "message queue" --limit 3 --json
npx --no-install locus-draw assets --pack tech show load-balancer
```

`search` joins the query words. Its JSON contains `{result, descriptor}` pairs and `--explain` shows ranking details. `search-many` keeps each argument separate, including repeated phrases and misses. The default limit is three **per query**. Each JSON group contains `query` and `matches`. A match contains `pack`, `id`, `qualifiedId`, `group`, `label` and `description`. Search summaries shorten descriptions longer than 180 characters. A miss has an empty array.

Repeat `--pack` to restrict the search or use `all` alone. Use `--group` for one group and `--project` to select a project. Quote multiword descriptions and use positive integer limits. A blank concept fails the whole command. Always specify a page size for JSON lists.

Never place rank 1 automatically. Check the description, then use the bare ID with `show` to verify the group and filename. Try a synonym or omit the icon if it is ambiguous. For mixed packs and strict C4, follow the [identifier rules](../../skills/locus-draw/references/setup/icon-catalog.md#choose-the-right-identifier).

## Migrate search consumers

The canonical v3 `manifest.json` uses English `label` and `description` strings. `keywords`, `synonyms` and `negative_keywords` are arrays of strings. Replace reads of `labels.en` and `descriptions.en` and remove the `.en` suffix from term arrays and reason paths. The CSV retains its identity columns and uses the same flat search fields. Remove `--lang` from scripts. Keep language settings for diagram labels unchanged.

`parseAssetManifest` accepts v2 input and normalizes the English fields in memory to v3. Supply the English values before migrating localized records. Reject mixed canonical schemas. Legacy v1 arrays and `bundledManifest()` preserve the identity projection. Lightweight [custom packs](custom-libraries.md) continue to accept simple strings, term arrays and legacy English fields. For lightweight v1 only, existing `labels.en` and `descriptions.en` take precedence over flat values. Keep a flat English fallback when only a different translation is present. Draw leaves external files unchanged. Back up your source before updating it with your own tooling.

`locus-draw assets --pack tech export ./tech-catalog` writes the canonical manifest, CSV, `PROVENANCE.md` and SVGs. Export is optional for local inspection.

## Use an icon in JavaScript

Run this `.mjs` module from the project directory. It selects a known tech
icon and writes a scene with the icon embedded.

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";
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
for (const match of suggestions) {
  console.log(getAssetDescriptor(match.pack, match.id));
}

const scene = new Scene({ assetRegistry: tech });
scene.placeAsset("load-balancer", 40, 40, 64, { tint: "#1d4ed8" });
scene.write("load-balancer.excalidraw");
```

All bundled SVGs authored with `currentColor` (the 12 `arch_*` outlines plus all 64 `general` and 64 `tech` monochrome icons) support monochrome tinting via `scene.placeAsset(id, x, y, size, { tint: "#1d4ed8" })` and browser `loadIconFile(id, "#1d4ed8")`.

`searchAssets` covers built-in packs. A default scene resolves `core`.
To use other packs, choose the matching registry as above. For configured
packs, use `AssetRegistry.fromConfig({ project: "." })` from the project
root. It includes `core` and the configured packs. Pass
`{ project: ".", packs: ["tech", "general"] }` for an explicit selection.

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

Use full IDs, short aliases, group and name, or numeric codes with the `core` registry above.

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

A generator can discover IDs directly through the registry.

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

The source checkout provides optional packs under `examples/custom-libraries/` (`science-pack`, `humanities-pack`, `business-pack`, `health-pack`, `travel-pack`, and `football-tactics/packs/football`). To add these or your own project-local/personal SVG/PNG icon packs alongside `core`, `trading`, `general`, and `tech`, declare `assetPacks` or register a Locus Draw Library in `.locus/locus.draw.json` or `~/.locus-draw/settings.json` and load them with `AssetRegistry.loadPack()` or `AssetRegistry.fromConfig()`. See [Custom asset packs and domain libraries](custom-libraries.md).
