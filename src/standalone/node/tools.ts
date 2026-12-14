import { execFile } from "node:child_process";
import { access, constants, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
export const PLANTUML_VERSION = "1.2026.6";

export function toolCache() {
  const home = homedir();
  const base = process.platform === "win32" ? process.env.LOCALAPPDATA :
    process.platform === "darwin" ? join(home, "Library", "Caches") : process.env.XDG_CACHE_HOME;
  return join(base && isAbsolute(base) ? base : join(home, ".cache"), "locus-draw");
}

export const managedPlantuml = () => join(toolCache(), `plantuml-${PLANTUML_VERSION}.jar`);

export async function isExecutable(path: string) {
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export async function javaBinary(env: NodeJS.ProcessEnv) {
  const folders = (env.PATH ?? "").split(delimiter).filter(isAbsolute);
  if (env.JAVA_HOME && isAbsolute(env.JAVA_HOME)) folders.unshift(join(env.JAVA_HOME, "bin"));
  if (process.platform === "darwin") {
    // Homebrew's OpenJDK is keg-only. /usr/bin/java may be just a launcher stub.
    for (const base of ["/opt/homebrew", "/usr/local"]) folders.push(join(base, "opt", "openjdk", "bin"));
    folders.push("/usr/bin");
  }
  for (const dir of new Set(folders)) {
    const file = join(dir, process.platform === "win32" ? "java.exe" : "java");
    if (!await isExecutable(file)) continue;
    try {
      const { stdout, stderr } = await execute(file, ["-version"], { env, timeout: 5000, windowsHide: true });
      if (/version "\d/.test(stdout + stderr)) return file;
    } catch { /* Try the next runtime. */ }
  }
}
