const SOURCE_HELP =
  "Locus Draw source commands:\n  locus-draw compile --source diagram.puml --out source.map.json\n  locus-draw build --source diagram.puml --out-dir new-directory [--chromium executable] [--plantuml executable] [--mode transfer|legacy] [--svg]\n  locus-draw preview --source diagram.puml --out-dir new-preview-directory\n  locus-draw style add --dir source-directory [--project directory]\n  locus-draw settings [--project directory]\n  locus-draw library list|show [name] [--project directory] [--json]\n\n";

export async function main(args = process.argv.slice(2)): Promise<number> {
  const [command] = args;
  if (command === "doctor" || command === "setup" || command === "compile" || command === "build" || command === "preview" || command === "settings" || command === "style" || command === "library") {
    try {
      const run = command === "doctor" || command === "setup" ? (await import("./setup.js")).setupMain
        : command === "settings" ? (await import("./settings.js")).settingsMain
        : command === "style" ? (await import("./style.js")).styleMain
        : command === "library" ? (await import("./library.js")).libraryMain
        : (await import("./source.js")).sourceMain;
      return await run(args);
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      const code = "code" in failure ? failure.code : undefined;
      const diagnostics = "diagnostics" in failure ? failure.diagnostics : undefined;
      process.stderr.write(JSON.stringify({
        error: failure.message,
        ...(code ? { code } : {}),
        ...(diagnostics ? { diagnostics } : {}),
      }) + "\n");
      return 1;
    }
  }
  if (command === undefined || command === "--help" || command === "help" || command === "-h")
    process.stdout.write(SOURCE_HELP + "Runtime tools:\n" + (await import("./setup.js")).SETUP_HELP + "\n\n");
  const { authoringMain } = await import("./authoring.js");
  return authoringMain(args);
}
