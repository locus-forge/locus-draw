import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AssetRegistry, Scene, buildDiagramSpec } from "@locus-forge/locus-draw";

const packageRoot = dirname(fileURLToPath(import.meta.resolve("@locus-forge/locus-draw/package.json")));
const cli = join(packageRoot, "dist/bin/locus-draw.js");
const root = mkdtempSync(join(tmpdir(), "draw-lookup-"));
const config = join(root, ".locus/locus.draw.json");
const profile = { home: root, project: root };
const run = (...args) => execFileSync(process.execPath, [cli, "assets", ...args, "--project", root, "--json"], {
  cwd: root, env: { ...process.env, HOME: root, USERPROFILE: root }, encoding: "utf8",
});
const discover = (...args) => JSON.parse(run(...args));

async function checkPlacement(ids, labels, folder, assetRegistry) {
  const scene = new Scene({ assetRegistry, seed: 44 });
  const expected = ids.map((id, i) => {
    scene.placeAsset(id, i * 210 + 64, 0, 60);
    scene.text(i * 210, 78, labels[i], { family: 2, width: 188, align: "center" });
    return assetRegistry.resolve(id).data;
  });
  await scene.export(folder);
  const reopened = JSON.parse(readFileSync(join(folder, "scene.excalidraw"), "utf8"));
  const images = reopened.elements.filter(e => e.type === "image");
  assert.equal(images.length, ids.length);
  assert.equal(Object.keys(reopened.files).length, new Set(ids).size);
  assert.deepEqual(reopened.elements.filter(e => e.type === "text").map(e => e.text), labels);
  images.forEach(({ fileId }, i) => {
    const data = reopened.files[fileId].dataURL.split(",")[1];
    assert.deepEqual(Buffer.from(data, "base64"), expected[i]);
  });
  assert.equal(readFileSync(join(folder, "scene.png")).toString("ascii", 1, 4), "PNG");
}

function checkPackageLinks() {
  const { version } = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
  const release = `locus-forge/locus-draw/blob/v${version}/`;
  for (const path of ["README.md", "docs/index.md", "assets/README.md", "docs/guides/custom-libraries.md"]) {
    const body = readFileSync(join(packageRoot, path), "utf8");
    if (path === "README.md" || path === "docs/index.md") assert.ok(body.includes(release + "docs/catalog/README.md"));
    if (path === "assets/README.md") {
      assert.equal(body.split(`raw.githubusercontent.com/locus-forge/locus-draw/v${version}/examples/custom-libraries/`).length - 1, 6);
      assert.equal(body.split(release + "examples/custom-libraries/").length - 1, 6);
    }
    for (const [, target] of body.matchAll(/(?:\]\(|src="|^\[[^\]]+\]: )([^\s)"]+)/gm)) {
      if (/^(https?:|#)/.test(target)) continue;
      assert.ok(existsSync(join(packageRoot, dirname(path), target.split("#")[0])), `${path} -> ${target}`);
    }
  }
  for (const path of ["docs/catalog", "examples/custom-libraries"]) assert.ok(!existsSync(join(packageRoot, path)));
}

function checkKnownArchitectureIcons() {
  const guide = readFileSync(join(packageRoot, "skills/locus-draw/references/setup/icon-catalog.md"), "utf8");
  const known = guide.split("## Search only for missing roles")[0];
  const rows = [...known.matchAll(/^\| [^|]+ \| (tech|core) \| `([a-z0-9_-]+)` \|$/gm)];
  const registries = { core: AssetRegistry.bundled(), tech: AssetRegistry.bundled("tech") };
  const ids = new Set();
  for (const [, pack, id] of rows) {
    assert.equal(registries[pack].resolve(id).id, id);
    ids.add(id);
  }
  for (const id of ["database-sql", "api-plug", "load-balancer", "message-broker", "arch_message_queue_03-07"]) {
    assert.ok(ids.has(id), "Missing direct icon mapping for " + id);
  }

  // Exercise the known single-pack path before issuing any CLI request.
  const assetRegistry = registries.tech;
  const result = buildDiagramSpec({
    template: "c4.container",
    title: "Orders",
    system: {
      id: "orders", name: "Orders", description: "Collect orders and retain their history.",
      containers: [
        { id: "api", name: "Orders API", technology: "HTTP", description: "Accept orders.", iconId: "api-plug" },
        { id: "store", name: "Order data", technology: "PostgreSQL", description: "Store orders.", iconId: "database-sql" },
      ],
    },
    relationships: [{ id: "save", from: "api", to: "store", description: "Save order", technology: "SQL" }],
  }, { assetRegistry });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(Object.keys(result.scene.toObject().files).length, 2);
}

try {
  mkdirSync(dirname(config));
  checkKnownArchitectureIcons();
  checkPackageLinks();
  const queries = ["load balancer", "database sql", "message queue"];
  const groups = discover("search-many", ...queries, "--limit", "3");
  const ids = groups.map(g => g.matches[0].qualifiedId);
  assert.deepEqual(ids, ["tech:load-balancer", "tech:database-sql", "core:arch_message_queue_03-07"]);
  for (const group of groups) {
    const hit = group.matches[0];
    const shown = discover("--pack", hit.pack, "show", hit.id);
    assert.equal(shown.group, hit.group);
    assert.equal(shown.filename, hit.id + ".svg");
  }
  const defaults = await AssetRegistry.fromConfig(profile);
  assert.throws(() => defaults.resolve(ids[0]));
  const selected = await AssetRegistry.fromConfig({ ...profile, packs: ["tech", "core"] });
  await checkPlacement(ids, ["Load balancer", "SQL database", "Message queue"], join(root, "requests"), selected);
  const tech = discover("--pack", "tech", "search", "relational data", "--limit", "3");
  assert.equal(tech[0].result.id, "database-sql");
  const pages = [0, 4].flatMap(offset => discover("--pack", "tech", "list", "--group", "backend-cloud-net", "--limit", "4", "--offset", String(offset)));
  assert.equal(new Set(pages.map(a => a.id)).size, 8);

  // Optional packs arrive as local input, outside the installed archive.
  if (process.argv[2]) {
    const folder = resolve(process.argv[2]);
    const names = ["business", "health", "humanities", "science", "travel"];
    const assetPacks = names.map(name => ({ name, path: `../${name}-pack` }));
    const libraries = [{ name: "football-tactics", path: "../football-tactics" }];
    for (const dir of [...names.map(n => n + "-pack"), "football-tactics"]) {
      cpSync(join(folder, dir), join(root, dir), { recursive: true });
    }
    writeFileSync(config, JSON.stringify({ assetPacks, libraries }));
    const watches = discover("search-many", "stopwatch", "--pack", "football", "--pack", "general", "--limit", "2")[0].matches;
    const watchIds = watches.map(w => w.qualifiedId);
    assert.deepEqual(watchIds.toSorted(), ["football:stopwatch", "general:stopwatch"]);
    const both = await AssetRegistry.fromConfig({ ...profile, packs: ["football", "general"] });
    const optionalOnly = await AssetRegistry.fromConfig({ ...profile, packs: ["football"] });
    assert.throws(() => optionalOnly.resolve("general:stopwatch"));
    assert.ok(optionalOnly.resolve("football:stopwatch"));
    await checkPlacement(watchIds, ["Timer A", "Timer B"], join(root, "timers"), both);
    const spec = {
      template: "c4.container", title: "Clocks",
      system: {
        id: "clocks", name: "Clocks", description: "Compare timing sources.",
        containers: watchIds.map((iconId, i) => ({
          id: `timer-${i}`, name: `Timer ${i}`, description: "Measure elapsed time.", technology: "Clock", iconId,
        })),
      }, relationships: [],
    };
    const alias = buildDiagramSpec(spec, { assetRegistry: both });
    assert.equal(alias.ok, false);
    assert.ok(alias.diagnostics.some(d => d.code === "UNKNOWN_ICON_ID"));
    const exact = AssetRegistry.merge(
      { registry: AssetRegistry.bundled("general"), prefix: "general", includeUnprefixed: false },
      { registry: AssetRegistry.loadPack(join(root, "football-tactics/packs/football"), { pack: "football" }), prefix: "football", includeUnprefixed: false },
    );
    const strict = buildDiagramSpec(spec, { assetRegistry: exact });
    assert.ok(strict.ok, JSON.stringify(strict.diagnostics));
    assert.equal(Object.keys(strict.scene.toObject().files).length, 2);
    writeFileSync(config, JSON.stringify({ assetPacks: [{ name: "missing", path: "../absent" }] }));
    assert.throws(() => AssetRegistry.fromConfigSync({ ...profile, packs: ["missing"] }), /does not exist|not found/);
  }
  console.log("Installed discovery, placement, reopen and release links passed", ids);
} finally {
  rmSync(root, { recursive: true, force: true });
}
