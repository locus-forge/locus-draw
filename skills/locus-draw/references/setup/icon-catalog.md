# Find and place an icon

Use an icon when it distinguishes a role, object or status at the final size. A clear label is often enough. Translate only the search concept into English. Preserve the requested language in responses and diagram labels.

## Use a known icon first

Keep a requested icon or trusted project convention. Leave standard C4 symbols intact. `Person`, `ContainerDb` and the store cylinder already convey their roles. The legacy `c4-reference-v1` profile does not accept `LM_Icon` or `iconId`.

For ordinary cards using one of these packs, pass the bare ID directly. Skip `packs`, `list`, `search` and `show` for a known match.

| Meaning | Pack | ID |
| --- | --- | --- |
| SQL database | tech | `database-sql` |
| API | tech | `api-plug` |
| Microservice | tech | `microservice-hex` |
| Load balancer | tech | `load-balancer` |
| Cache | tech | `cache-bolt` |
| Message broker | tech | `message-broker` |
| FIFO queue | tech | `queue-fifo` |
| Server rack | tech | `server-rack` |
| Cloud cluster | tech | `cloud-cluster` |
| Message queue | core | `arch_message_queue_03-07` |
| Browser | core | `arch_browser_03-02` |
| Git repository | core | `arch_git_repository_03-08` |

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const tech = AssetRegistry.bundled("tech");
const scene = new Scene({ assetRegistry: tech });
scene.placeAsset("database-sql", 0, 0, 48);
scene.write("database.excalidraw");
```

For a requested strict JS grid with icon cards, set `iconId: "api-plug"` or `iconId: "database-sql"` on the matching containers and pass `{ assetRegistry: tech }` to `buildDiagramSpec`. A native C4 database cylinder needs no additional glyph.

## Search only for missing roles

Use the same project throughout. From a project root without Git metadata, pass `--project .` to each CLI command and `project: "."` to `AssetRegistry.fromConfig`. When the domain is unclear, inspect pack names, then one group at a time. Always bound lists, including JSON. Skip this step when the intended pack is clear.

```sh
npx --no-install locus-draw assets packs
npx --no-install locus-draw assets --pack tech groups
npx --no-install locus-draw assets --pack tech list --group backend-cloud-net --limit 4 --offset 0
npx --no-install locus-draw assets --pack tech list --group backend-cloud-net --limit 4 --offset 4
```

Use `core` for agents and pipelines, `tech` for software, `general` for status and people, and `trading` for markets. For other domains, check the project's [pack settings](settings.md). Discovery reads manifests internally. Keep raw manifests and full lists out of the conversation.

```sh
npx --no-install locus-draw assets search "event notification" --pack tech --group backend-cloud-net --limit 3
npx --no-install locus-draw assets search-many "webhook" "binary tree" "calendar event" --limit 3 --json
npx --no-install locus-draw assets --pack tech show webhook-hook
```

Quote each concept separately. Each group preserves its query and up to three matches by default. Inspect `label`, `description`, pack and group. Use the bare `id` with `show` and check the filename and group. If the match is weak, try an English synonym, narrow the pack or omit the icon. Never invent an ID or automatically place the first hit.

## Choose the right identifier

| Target | Identifier and setup |
| --- | --- |
| Default `Scene` | Bare core ID. Select other packs explicitly. |
| Single pack | `AssetRegistry.bundled("tech")` or `AssetRegistry.loadPack(path, { pack })` with bare IDs. |
| Mixed scene, cards, bands or layout helpers | Pass a matching registry. Keep `qualifiedId` for each selected pack. |
| Strict `c4.container` | Use a single pack with bare IDs or a qualified-only merge below. |
| Tree and semantic redraw specifications | Select the supported pack and use its exact bare IDs. |
| Legacy `LM_Icon`, schema-v1 and browser icon helpers | Use exact bundled IDs only. Check profile support for overrides. For optional packs use a JS scene. |

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const assetRegistry = await AssetRegistry.fromConfig({ packs: ["tech", "core"] });
const scene = new Scene({ assetRegistry });
const ids = ["tech:load-balancer", "tech:database-sql", "core:arch_message_queue_03-07"];
ids.forEach((id, i) => scene.placeAsset(id, i * 72, 0, 48));
scene.write("icons.excalidraw");
```

Include all selected pack names in `packs`. With no list, `fromConfig()` includes core and configured external packs. Use `includeBundled: true` for all built-ins. A CLI hit does not load a pack into an existing scene.

Strict C4 validates canonical IDs. Qualified aliases from a normal combined registry can fail this check. Pass an explicit registry in `buildDiagramSpec(spec, { assetRegistry })`. For two stopwatches, supply the configured football pack folder as `footballPath`.

```js
const assetRegistry = AssetRegistry.merge(
  { registry: AssetRegistry.bundled("general"), prefix: "general", includeUnprefixed: false },
  { registry: AssetRegistry.loadPack(footballPath, { pack: "football" }), prefix: "football", includeUnprefixed: false },
);
```

Keep `general:stopwatch` and `football:stopwatch` distinct. Reopen the export and check the selected artwork and labels.

Browser consumers can list `iconIds`, check `isIconId`, and read packaged artwork with `loadIconSvg(id)` from `@locus-forge/locus-draw/assets/browser`. Use `loadIconFile(id, ink)` to materialize a six-digit hex ink on any bundled SVG containing `currentColor` (`arch_*`, `general`, and `tech`). To reopen a scene, decode its file key with `catalogIconForFile(fileId)` and pass the returned `id` and optional `ink` to `loadIconFile`. Distinct ink variants can coexist in the same scene. Legacy multicolor artwork keeps its original file key and colors.

See the [per-node appearance guide](../legacy/node-appearance.md) for the source fields and PlantUML annotations.
