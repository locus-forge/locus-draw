import { mkdtemp, readFile, writeFile, rm, access } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { it, expect, vi } from "vitest";
import { sourceMain } from "../../src/cli/source.js";
const text =
  '@startuml parcel\n!include <C4/C4_Component>\n!include locus-map.puml\nskinparam linetype ortho\ntitle Parcel\nLM_Question("Who receives it?")\nComponent(sender,"Sender")\nComponent(receiver,"Receiver")\nRel(sender,receiver,"sends")\n@enduml\n';
it.each([
  ["compile", "--source", "drawing.puml", "--svg"],
  ["preview", "--source", "drawing.puml", "--svg"],
  ["build", "--source", "drawing.map.json", "--svg"],
  ["build", "--source", "drawing.puml", "--mode", "legacy", "--svg"],
  ["build", "--source", "drawing.puml", "--svg", "--svg"],
].map(args => ({ args })))("refuses unsupported or duplicate SVG flags: $args", async ({ args }) => {
  await expect(sourceMain(args)).rejects.toMatchObject({
    diagnostics: [expect.objectContaining({ code: "CLI_ARGUMENT", path: "/svg" })],
  });
});
it("compile preserves source identity and refuses overwrite or invalid input before producing output", async () => {
  const root = await mkdtemp(join(tmpdir(), "draw-cli-test-"));
  const output = vi
    .spyOn(process.stdout, "write")
    .mockImplementation(() => true);
  try {
    const source = join(root, "parcel.puml"),
      compiled = join(root, "source.map.json");
    await writeFile(source, text);
    expect(
      await sourceMain(["compile", "--source", source, "--out", compiled]),
    ).toBe(0);
    expect(JSON.parse(await readFile(compiled, "utf8"))).toMatchObject({
      id: "parcel",
      schemaVersion: 1,
      relations: [{ id: "sender-receiver", from: "sender", to: "receiver" }],
    });
    await expect(
      sourceMain(["compile", "--source", source, "--out", compiled]),
    ).rejects.toMatchObject({ code: "EEXIST" });
    await writeFile(
      source,
      text.replace("@enduml", 'Rel(sender,receiver,"duplicates")\n@enduml'),
    );
    const invalidOutput = join(root, "invalid.map.json");
    await expect(
      sourceMain(["compile", "--source", source, "--out", invalidOutput]),
    ).rejects.toMatchObject({
      diagnostics: expect.arrayContaining([
        expect.objectContaining({
          code: "RELATION_ID_REQUIRED",
          line: 10,
          column: 1,
        }),
      ]),
    });
    await expect(access(invalidOutput)).rejects.toMatchObject({
      code: "ENOENT",
    });
  } finally {
    output.mockRestore();
    await rm(root, { recursive: true, force: true });
  }
});
it("build refuses an unavailable browser and invalid finite deadline without creating a result", async () => {
  const root = await mkdtemp(join(tmpdir(), "draw-cli-test-"));
  try {
    const source = join(root, "parcel.puml"),
      destination = join(root, "output");
    await writeFile(source, text);
    await expect(
      sourceMain([
        "build",
        "--source",
        source,
        "--out-dir",
        destination,
        "--chromium",
        join(root, "missing"),
        "--mode",
        "legacy",
      ]),
    ).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: "BROWSER_REQUIRED" })],
    });
    await expect(
      sourceMain([
        "build",
        "--source",
        source,
        "--out-dir",
        destination,
        "--chromium",
        process.execPath,
        "--timeout",
        "0",
        "--mode",
        "legacy",
      ]),
    ).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: "BROWSER_TIMEOUT" })],
    });
    await expect(access(destination)).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
