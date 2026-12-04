# Choose a catalog icon

Leave `iconId` unset to use the profile’s built-in role glyph. Set it only for a literal match that distinguishes sibling nodes of the same role. Use at most three to five explicit catalog icons per view. Avoid busy multicolor icons inside decision hexagons and storage cylinders.

For a **local server**, choose `data_server_stack_02-02` when its hosting role distinguishes it from another component. For a **Git checkout**, use `arch_git_repository_03-08`. An ordinary process step such as **Run the task build** starts with its title in `editorial-v4`. A database icon on a checkout suggests persistent application data.

## Architecture icons

The twelve core architecture drawings use a 24-unit grid and a single outline tinted with the card’s ink. Draw also ships the original 64 core and 64 trading drawings.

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

Search both packs from an installed project and inspect the returned descriptor before copying the canonical ID.

```sh
npx --no-install locus-draw assets search "git repository" --limit 5 --json
```

Browser consumers can list `iconIds`, check `isIconId`, and read packaged artwork with `loadIconSvg(id)` from `@locus-forge/locus-draw/assets/browser`. Use `loadIconFile(id, ink)` to materialize a six-digit hex ink. To reopen a scene, decode its file key with `catalogIconForFile(fileId)` and pass the returned `id` and optional `ink` to `loadIconFile`. Distinct ink variants can coexist in the same scene. Legacy artwork keeps its original file key and colors.

See the [per-node appearance guide](node-appearance.md) for the source fields and PlantUML annotations.
