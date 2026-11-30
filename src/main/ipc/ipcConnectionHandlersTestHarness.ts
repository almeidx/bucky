/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { ConnectionMetadata } from "../../shared/types.js";
import { makeConnection } from "../config/configStoreTestHarness.js";
import type { IpcContext } from "./ipcContext.js";

export function makeIpcConnectionInputHarness({
	connection = makeConnection(),
	findConnection = vi.fn(() => connection),
}: {
	connection?: ConnectionMetadata;
	findConnection?: ReturnType<typeof vi.fn>;
} = {}): IpcConnectionInputHarness {
	const configStore = {
		snapshot: {
			schemaVersion: 1,
			connections: [connection],
			rowSoftCeiling: 250_000,
			alwaysAskDownloadDirectory: false,
			verboseLogging: false,
		},
		findConnection,
		upsertConnection: vi.fn(async () => connection),
		removeConnection: vi.fn(async () => undefined),
	};
	const secretStore = {
		saveSecret: vi.fn(async () => undefined),
		deleteSecret: vi.fn(async () => undefined),
	};
	const s3 = {
		invalidateClientCache: vi.fn(),
		listBuckets: vi.fn(async () => []),
		testConnection: vi.fn(async () => ({
			ok: true,
			checkedAt: "2026-06-06T00:00:00.000Z",
			message: "Connected.",
		})),
	};
	const context = {
		configStore,
		stateStore: {
			snapshot: {
				schemaVersion: 1,
				tabs: [],
				layout: {
					inspectorOpen: true,
					transferDrawerOpen: true,
					diagnosticsOpen: false,
				},
				recentReports: [],
			},
		},
		secretStore,
		s3,
		queue: { transfers: [] },
		logger: { diagnostics: [] },
		capabilities: vi.fn(async () => ({
			keyringAvailable: true,
			importAwsReadable: true,
			importRcloneReadable: true,
			desktopIntegration: "electron-shell",
			warnings: [],
		})),
		broadcast: vi.fn(async () => undefined),
	} as unknown as IpcContext;

	return { configStore, connection, context, s3, secretStore };
}

interface IpcConnectionInputHarness {
	configStore: {
		findConnection: ReturnType<typeof vi.fn>;
		removeConnection: ReturnType<typeof vi.fn>;
		upsertConnection: ReturnType<typeof vi.fn>;
	};
	connection: ConnectionMetadata;
	context: IpcContext;
	s3: {
		invalidateClientCache: ReturnType<typeof vi.fn>;
		listBuckets: ReturnType<typeof vi.fn>;
		testConnection: ReturnType<typeof vi.fn>;
	};
	secretStore: {
		deleteSecret: ReturnType<typeof vi.fn>;
		saveSecret: ReturnType<typeof vi.fn>;
	};
}
