import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppPaths } from "../app/paths.js";

export async function makeLoggerPaths(
  prefix = "bucky-logger-",
): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), prefix));
  return {
    root,
    paths: {
      configDir: root,
      stateDir: root,
      logDir: root,
      tempDir: root,
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    },
  };
}

export async function expectLogToContain(root: string, text: string): Promise<void> {
  while (true) {
    try {
      if ((await readFile(join(root, "bucky.log"), "utf8")).includes(text)) {
        return;
      }
    } catch {
      // The diagnostic write is intentionally fire-and-forget.
    }
    await nextTick();
  }
}

export async function nextTick(): Promise<void> {
  await new Promise<void>((resolve) => setImmediate(resolve));
}
