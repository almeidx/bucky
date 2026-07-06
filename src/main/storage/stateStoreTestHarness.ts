import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppPaths } from "../app/paths.js";

export async function tempPaths(): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), "bucky-state-"));
  const paths: AppPaths = {
    configDir: root,
    stateDir: root,
    logDir: root,
    tempDir: root,
    configFile: join(root, "config.toml"),
    stateFile: join(root, "state.json"),
    partialRegistryFile: join(root, "partials.json"),
  };
  return { root, paths };
}
