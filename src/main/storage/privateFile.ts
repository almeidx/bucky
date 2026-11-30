import { chmod, readFile, rename, stat, writeFile } from "node:fs/promises";

const PRIVATE_FILE_MODE = 0o600;

/** Restricts an existing regular file to its owner. A failed repair never fails the caller. */
export async function repairPrivateFileMode(path: string): Promise<void> {
	try {
		if ((await stat(path)).isFile()) {
			await chmod(path, PRIVATE_FILE_MODE);
		}
	} catch {
		// Filesystems without POSIX modes reject chmod; the file is still usable.
	}
}

/**
 * Files written before versioning carry no `schemaVersion`. A version above `current`
 * was written by a newer release and must be left untouched.
 */
export function isSupportedSchemaVersion(value: unknown, current: number): boolean {
	return (
		value === undefined || (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= current)
	);
}

/** An owner-only file that is only ever replaced whole. */
export class PrivateFile {
	private queue: Promise<unknown> = Promise.resolve();

	constructor(readonly path: string) {}

	read(): Promise<string> {
		return readFile(this.path, "utf8");
	}

	repairMode(): Promise<void> {
		return repairPrivateFileMode(this.path);
	}

	/** Runs `task` once every earlier task has settled. A failure rejects its own caller only. */
	serialize<T>(task: () => Promise<T>): Promise<T> {
		const pending = this.queue.then(task);
		this.queue = pending.catch(() => undefined);
		return pending;
	}

	/** Readers see the old content or the new content, never a partial write. */
	async replace(payload: string): Promise<void> {
		const tmp = `${this.path}.tmp`;
		await writeFile(tmp, payload, { mode: PRIVATE_FILE_MODE });
		// `mode` applies only when writeFile creates the file; a leftover tmp keeps its old mode.
		await chmod(tmp, PRIVATE_FILE_MODE);
		await rename(tmp, this.path);
	}
}
