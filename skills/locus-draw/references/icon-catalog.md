# Find a catalog icon

Draw ships 64 core icons and 64 trading icons. Search both packs from an installed project:

```sh
npx --no-install locus-draw assets search "data quality" --limit 5 --json
```

Read each candidate's `result.id` and descriptor. Copy the selected ID verbatim into the node's `iconId` or its `LM_Icon` annotation. For a quality check, the catalog includes `data_data_quality_check_02-11`. For an order book, it includes `trading_order_book_01-15`.

Browser consumers import `iconIds`, `isIconId`, `loadIconSvg` and `loadIconFile` from `@locus-forge/locus-draw/assets/browser`. Listing and validating IDs loads the index. Requesting artwork loads the selected packaged SVG. The file resolver returns an Excalidraw image file with the stable v1 reference.

The [per-node guide](node-appearance.md) shows how to combine an icon, a badge and an outline.
