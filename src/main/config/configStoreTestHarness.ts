import { chmod, rm, writeFile } from "node:fs/promises";
import { afterEach, beforeEach } from "vitest";
import type { AppConfig, ConnectionId, ConnectionMetadata, CreateConnectionInput } from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { tempAppPaths } from "../storage/tempAppPathsTestHarness.js";
import { ConfigStore } from "./configStore.js";

export function useTempConfigDir(): { readonly root: string; readonly paths: AppPaths } {
	const current = { root: "", paths: undefined as unknown as AppPaths };

	beforeEach(async () => {
		Object.assign(current, await tempAppPaths("bucky-config-"));
	});

	afterEach(async () => {
		await chmod(current.root, 0o700).catch(() => undefined);
		await rm(current.root, { recursive: true, force: true });
	});

	return current;
}

/** A store whose warnings go nowhere. */
export function openConfigStore(paths: AppPaths): ConfigStore {
	return new ConfigStore(paths, { warn: () => undefined });
}

export async function loadRestoredConfig(paths: AppPaths, toml: string): Promise<AppConfig> {
	await writeFile(paths.configFile, toml);
	return await openConfigStore(paths).load();
}

export function createConnectionInput(overrides: Partial<CreateConnectionInput> = {}): CreateConnectionInput {
	return {
		displayName: "Local",
		provider: "minio",
		endpoint: "http://localhost:9000",
		region: "us-east-1",
		addressing: "path",
		skipTlsVerify: false,
		acceptedHttpWarning: true,
		acceptedTlsWarning: false,
		pinnedBuckets: [],
		secret: { accessKeyId: "minioadmin", secretAccessKey: "minioadmin" },
		...overrides,
	};
}

export function makeConnection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
	return {
		id: "conn" as ConnectionId,
		displayName: "Object storage",
		provider: "custom",
		endpoint: "https://objects.example.test",
		region: "us-east-1",
		addressing: "path",
		maskedAccessKeyId: "AKIA",
		skipTlsVerify: false,
		acceptedHttpWarning: false,
		acceptedTlsWarning: false,
		pinnedBuckets: [],
		bucketRegions: {},
		status: "unverified",
		secretStorage: "plaintext",
		createdAt: "2026-06-06T00:00:00.000Z",
		updatedAt: "2026-06-06T00:00:00.000Z",
		...overrides,
	};
}
