import { isRecord } from "../../shared/guards.js";
import type { AppPaths } from "../app/paths.js";
import {
	isOwnedPartialFile,
	samePartialFileIdentity,
	removeOwnedPartialFile,
	type OwnedPartialFile,
} from "./ownedPartialFile.js";
import { isSupportedSchemaVersion, PrivateFile } from "./privateFile.js";

const PARTIAL_REGISTRY_SCHEMA_VERSION = 2;

/** `supported: false` is a registry from a newer release, which must not be rewritten. */
interface PartialRegistryLoadResult {
	files: Map<string, OwnedPartialFile>;
	supported: boolean;
}

export class PartialFileRegistry {
	private readonly file: PrivateFile;

	constructor(paths: AppPaths) {
		this.file = new PrivateFile(paths.partialRegistryFile);
	}

	async register(file: OwnedPartialFile): Promise<void> {
		if (!isOwnedPartialFile(file)) return;
		return this.file.serialize(async () => {
			const result = await this.load();
			if (!result.supported) return;
			result.files.set(file.path, file);
			await this.save(result.files);
		});
	}

	async unregister(file: OwnedPartialFile): Promise<void> {
		if (!isOwnedPartialFile(file)) return;
		return this.file.serialize(async () => {
			const result = await this.load();
			if (!result.supported) return;
			const registered = result.files.get(file.path);
			if (registered && samePartialFileIdentity(registered, file)) result.files.delete(file.path);
			await this.save(result.files);
		});
	}

	async sweep(): Promise<number> {
		return this.file.serialize(async () => {
			const result = await this.load();
			if (!result.supported) return 0;
			const remaining = new Map<string, OwnedPartialFile>();
			let removed = 0;
			for (const file of result.files.values()) {
				try {
					if (await removeOwnedPartialFile(file)) removed += 1;
				} catch {
					remaining.set(file.path, file);
				}
			}
			await this.save(remaining);
			return removed;
		});
	}

	private async load(): Promise<PartialRegistryLoadResult> {
		try {
			const parsed: unknown = JSON.parse(await this.file.read());
			await this.file.repairMode();
			if (!isRecord(parsed)) {
				return { files: new Map(), supported: true };
			}
			if (!isSupportedSchemaVersion(parsed.schemaVersion, PARTIAL_REGISTRY_SCHEMA_VERSION)) {
				return { files: new Map(), supported: false };
			}
			// Registries before version 2 listed bare paths, which cannot prove ownership:
			// migration drops the entries and leaves their files on disk.
			if (parsed.schemaVersion !== PARTIAL_REGISTRY_SCHEMA_VERSION || !Array.isArray(parsed.partFiles)) {
				return { files: new Map(), supported: true };
			}
			return {
				files: new Map(parsed.partFiles.filter(isOwnedPartialFile).map((file) => [file.path, file])),
				supported: true,
			};
		} catch {
			return { files: new Map(), supported: true };
		}
	}

	private async save(files: Map<string, OwnedPartialFile>): Promise<void> {
		await this.file.replace(
			JSON.stringify(
				{
					schemaVersion: PARTIAL_REGISTRY_SCHEMA_VERSION,
					partFiles: [...files.keys()].sort().map((path) => files.get(path)!),
				},
				null,
				2,
			),
		);
	}
}
