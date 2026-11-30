import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppPaths } from "../app/paths.js";

/** `AppPaths` with every directory collapsed onto `root` and the production file names. */
export function appPathsAt(root: string): AppPaths {
	return {
		configDir: root,
		stateDir: root,
		logDir: root,
		tempDir: root,
		configFile: join(root, "config.toml"),
		stateFile: join(root, "state.json"),
		partialRegistryFile: join(root, "partials.json"),
	};
}

export async function tempAppPaths(prefix: string): Promise<{ root: string; paths: AppPaths }> {
	const root = await mkdtemp(join(tmpdir(), prefix));
	return { root, paths: appPathsAt(root) };
}
