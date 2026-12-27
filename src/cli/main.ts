const HELP = [
  "Locus Draw settings and libraries:",
  "  locus-draw settings [--project directory]",
  "  locus-draw library list|show [name] [--project directory] [--json]",
  "",
  "Runtime tools:",
].join("\n");

export async function main(args = process.argv.slice(2)): Promise<number> {
  const [command] = args;
  if (command === "doctor" || command === "setup" || command === "settings" || command === "library") {
    try {
      const run = command === "doctor" || command === "setup" ? (await import("./setup.js")).setupMain
        : command === "settings" ? (await import("./settings.js")).settingsMain
        : (await import("./library.js")).libraryMain;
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
    process.stdout.write(HELP + "\n" + (await import("./setup.js")).SETUP_HELP + "\n\n");
  const { authoringMain } = await import("./authoring.js");
  return authoringMain(command === "help" ? ["--help"] : args);
}
