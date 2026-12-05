# Choose a catalog icon

Leave `iconId` unset to use the profile’s built-in role glyph. Set it only for a literal match that distinguishes sibling nodes of the same role. Use at most three to five explicit catalog icons per view. Avoid busy multicolor icons inside decision hexagons and storage cylinders.

For a **local server**, choose `data_server_stack_02-02` when its hosting role distinguishes it from another component. For a **Git checkout**, use `arch_git_repository_03-08`. An ordinary process step such as **Run the task build** starts with its title in `editorial-v4`. A database icon on a checkout suggests persistent application data.

## Bundled icon packs

Draw bundles four packs (268 icons total): `core` (76 icons: `agents`, `data`, and twelve 24-unit `arch_*` outlines), `trading` (64 icons), `general` (64 monochrome `currentColor` icons across `people-roles`, `study-knowledge`, `process-decisions`, `time-status-tools`), and `tech` (64 monochrome `currentColor` icons across `hardware-os`, `data-structures-algo`, `backend-cloud-net`, `devtools-security`). Optional external packs (`science`, `humanities`, `business`, `health`, `travel`, `football`) load through `assetPacks`.

| Recognizable object | Canonical ID |
| --- | --- |
| Terminal prompt | `arch_terminal_03-01` |
| Browser window | `arch_browser_03-02` |
| Configuration file | `arch_config_file_03-03` |
| Instruction booklet | `arch_skill_booklet_03-04` |
| Build package | `arch_build_package_03-05` |
| Protocol adapter | `arch_adapter_03-06` |
| Message queue | `arch_message_queue_03-07` |
| Git repository | `arch_git_repository_03-08` |
| Local folder | `arch_folder_03-09` |
| Markdown document | `arch_markdown_document_03-10` |
| Inspector lens | `arch_inspector_03-11` |
| Validation shield | `arch_validation_shield_03-12` |

Discover icons progressively from an installed project using batched CLI commands, and inspect the returned candidate before copying the canonical ID:

```sh
npx --no-install locus-draw assets packs
npx --no-install locus-draw assets --pack general groups
npx --no-install locus-draw assets --pack general list --group people-roles --limit 16 --offset 0
npx --no-install locus-draw assets search "git repository" --pack core --limit 5
npx --no-install locus-draw assets search "database" --pack tech --group backend-cloud-net --limit 5
```

Browser consumers can list `iconIds`, check `isIconId`, and read packaged artwork with `loadIconSvg(id)` from `@locus-forge/locus-draw/assets/browser`. Use `loadIconFile(id, ink)` to materialize a six-digit hex ink on any bundled SVG containing `currentColor` (`arch_*`, `general`, and `tech`). To reopen a scene, decode its file key with `catalogIconForFile(fileId)` and pass the returned `id` and optional `ink` to `loadIconFile`. Distinct ink variants can coexist in the same scene. Legacy multicolor artwork keeps its original file key and colors.

See the [per-node appearance guide](node-appearance.md) for the source fields and PlantUML annotations.
