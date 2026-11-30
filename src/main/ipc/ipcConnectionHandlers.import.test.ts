/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import type { IpcContext } from "./ipcContext.js";
import { getIpcHandler, importersMock, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

function createImportConnectionIpcContext(
	options: {
		connections?: unknown[];
		upsertConnectionResult?: unknown;
	} = {},
) {
	const configStore = {
		snapshot: {
			schemaVersion: 1,
			connections: options.connections ?? [],
			rowSoftCeiling: 250_000,
			alwaysAskDownloadDirectory: false,
			verboseLogging: false,
		},
		removeConnection: vi.fn<(id: ConnectionId) => Promise<void>>(async () => undefined),
		upsertConnection: vi.fn<() => Promise<unknown>>(async () => options.upsertConnectionResult),
	};
	const secretStore = { saveSecret: vi.fn<() => Promise<void>>(async () => undefined) };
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
		s3: {
			invalidateClientCache: vi.fn<(connectionId: ConnectionId) => void>(),
		},
		queue: { transfers: [] },
		logger: { diagnostics: [] },
		capabilities: vi.fn<
			() => Promise<{
				keyringAvailable: boolean;
				importAwsReadable: boolean;
				importRcloneReadable: boolean;
				desktopIntegration: "electron-shell";
				warnings: unknown[];
			}>
		>(async () => ({
			keyringAvailable: true,
			importAwsReadable: true,
			importRcloneReadable: true,
			desktopIntegration: "electron-shell",
			warnings: [],
		})),
		broadcast: vi.fn<() => Promise<void>>(async () => undefined),
	} as unknown as IpcContext;
	return { context, configStore, secretStore };
}

describe("IPC imported connection registration", () => {
	const originalPath = process.env.PATH;

	beforeEach(() => {
		process.env.PATH = "";
		resetIpcTestHarnessMocks();
	});

	afterEach(() => {
		process.env.PATH = originalPath;
	});

	it("requires explicit HTTP warning acceptance for imported connections with secrets", async () => {
		const { registerIpc } = await import("./ipc.js");
		const inputSecret = {
			accessKeyId: " AKIA ",
			secretAccessKey: " secret ",
			sessionToken: " token ",
			sessionExpiresAt: 123,
		};
		const normalizedSecret = {
			accessKeyId: "AKIA",
			secretAccessKey: "secret",
			sessionToken: "token",
		};
		const connection = {
			id: "conn" as ConnectionId,
			displayName: "Imported",
			provider: "custom",
			endpoint: "HTTP://127.0.0.1:9000",
			region: "us-east-1",
			addressing: "path",
			maskedAccessKeyId: "AKIA",
			skipTlsVerify: false,
			acceptedHttpWarning: true,
			pinnedBuckets: [],
			bucketRegions: {},
			status: "unverified",
			secretStorage: "plaintext",
			createdAt: "2026-06-06T00:00:00.000Z",
			updatedAt: "2026-06-06T00:00:00.000Z",
		};
		const { context, configStore, secretStore } = createImportConnectionIpcContext({
			connections: [connection],
			upsertConnectionResult: connection,
		});
		importersMock.loadImportMaterial.mockResolvedValue({
			candidate: {
				id: "rclone:local",
				source: "rclone",
				profileName: "local",
				displayName: "Imported",
				endpoint: "HTTP://127.0.0.1:9000",
				requiresHttpWarning: false,
				hasSecret: true,
			},
			secret: inputSecret,
		});

		registerIpc(context);
		const handler = getIpcHandler("import:connection");

		await expect(handler({}, "rclone:local")).rejects.toThrow("Import requires explicit acceptance");
		expect(configStore.upsertConnection).not.toHaveBeenCalled();

		await expect(handler({}, "rclone:local", "true")).rejects.toThrow("Import requires explicit acceptance");
		expect(configStore.upsertConnection).not.toHaveBeenCalled();

		await handler({}, "rclone:local", true);

		expect(configStore.upsertConnection).toHaveBeenCalledWith(
			expect.objectContaining({
				endpoint: "HTTP://127.0.0.1:9000",
				acceptedHttpWarning: true,
				secret: normalizedSecret,
			}),
		);
		expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, normalizedSecret, {
			allowPlaintextFallback: false,
		});
		expect(context.broadcast).toHaveBeenCalled();
	});

	it("normalizes import candidate IPC ids before loading material", async () => {
		const { registerIpc } = await import("./ipc.js");
		importersMock.loadImportMaterial.mockResolvedValueOnce(undefined);

		registerIpc(createImportConnectionIpcContext().context);
		const handler = getIpcHandler("import:connection");

		await expect(handler({}, " import-1 ")).rejects.toThrow("no readable secret material");

		expect(importersMock.loadImportMaterial).toHaveBeenCalledWith("import-1");
	});

	it("requires plaintext consent before importing credentials when the keyring is unavailable", async () => {
		const { registerIpc } = await import("./ipc.js");
		const connection = {
			id: "conn" as ConnectionId,
			displayName: "Imported",
			provider: "custom" as const,
			endpoint: "https://objects.example.test",
			region: "us-east-1",
			addressing: "path" as const,
			maskedAccessKeyId: "AKIA",
			skipTlsVerify: false,
			acceptedHttpWarning: false,
			pinnedBuckets: [],
			bucketRegions: {},
			status: "unverified" as const,
			secretStorage: "keyring" as const,
			createdAt: "2026-06-06T00:00:00.000Z",
			updatedAt: "2026-06-06T00:00:00.000Z",
		};
		const { context, configStore, secretStore } = createImportConnectionIpcContext({
			upsertConnectionResult: connection,
		});
		importersMock.loadImportMaterial.mockResolvedValue({
			candidate: {
				id: "aws:default",
				source: "aws",
				profileName: "default",
				displayName: "Imported",
				hasSecret: true,
			},
			secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
		});
		secretStore.saveSecret.mockRejectedValueOnce(new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR));

		registerIpc(context);
		const handler = getIpcHandler("import:connection");

		await expect(handler({}, "aws:default")).rejects.toThrow(PLAINTEXT_CONSENT_REQUIRED_ERROR);
		expect(configStore.upsertConnection).toHaveBeenCalledOnce();
		expect(secretStore.saveSecret).toHaveBeenLastCalledWith(
			connection,
			{ accessKeyId: "AKIA", secretAccessKey: "secret" },
			{ allowPlaintextFallback: false },
		);
		expect(context.broadcast).not.toHaveBeenCalled();
		expect(configStore.removeConnection).toHaveBeenCalledOnce();
		expect(configStore.removeConnection).toHaveBeenCalledWith(connection.id);

		await handler({}, "aws:default", false, true);

		expect(secretStore.saveSecret).toHaveBeenLastCalledWith(
			connection,
			{ accessKeyId: "AKIA", secretAccessKey: "secret" },
			{ allowPlaintextFallback: true },
		);
		expect(context.broadcast).toHaveBeenCalledOnce();
		expect(configStore.upsertConnection).toHaveBeenCalledTimes(2);
		expect(configStore.removeConnection).toHaveBeenCalledOnce();
	});

	it("rejects malformed import candidate IPC ids before loading material", async () => {
		const { registerIpc } = await import("./ipc.js");
		const { context, configStore, secretStore } = createImportConnectionIpcContext();

		registerIpc(context);
		const handler = getIpcHandler("import:connection");

		await expect(handler({}, " ")).rejects.toThrow("Import candidate id must be a non-empty string");
		await expect(handler({}, 123)).rejects.toThrow("Import candidate id must be a non-empty string");

		expect(importersMock.loadImportMaterial).not.toHaveBeenCalled();
		expect(configStore.upsertConnection).not.toHaveBeenCalled();
		expect(secretStore.saveSecret).not.toHaveBeenCalled();
		expect(context.broadcast).not.toHaveBeenCalled();
	});

	it("rejects malformed imported secret material before touching stores", async () => {
		const { registerIpc } = await import("./ipc.js");
		const { context, configStore, secretStore } = createImportConnectionIpcContext();
		importersMock.loadImportMaterial.mockResolvedValue({
			candidate: {
				id: "aws:default",
				source: "aws",
				profileName: "default",
				displayName: "Imported",
				endpoint: "https://s3.example.test",
			},
			secret: { accessKeyId: "AKIA" },
		});

		registerIpc(context);
		const handler = getIpcHandler("import:connection");

		await expect(handler({}, "aws:default")).rejects.toThrow("no readable secret material");

		expect(configStore.upsertConnection).not.toHaveBeenCalled();
		expect(secretStore.saveSecret).not.toHaveBeenCalled();
		expect(context.broadcast).not.toHaveBeenCalled();
	});

	it("imports connections with provider defaults when candidates omit connection hints", async () => {
		const { registerIpc } = await import("./ipc.js");
		const connection = {
			id: "conn" as ConnectionId,
			displayName: "Imported default",
			provider: "cloudflare-r2",
			endpoint: "https://<account-id>.r2.cloudflarestorage.com",
			region: "auto",
			addressing: "path",
			maskedAccessKeyId: "AKIA",
			skipTlsVerify: false,
			acceptedHttpWarning: false,
			pinnedBuckets: [],
			bucketRegions: {},
			status: "unverified",
			secretStorage: "plaintext",
			createdAt: "2026-06-06T00:00:00.000Z",
			updatedAt: "2026-06-06T00:00:00.000Z",
		};
		const { context, configStore, secretStore } = createImportConnectionIpcContext({
			connections: [connection],
			upsertConnectionResult: connection,
		});
		const normalizedSecret = {
			accessKeyId: "AKIA",
			secretAccessKey: "secret",
			sessionExpiresAt: "2026-06-08T12:00:00.000Z",
		};
		importersMock.loadImportMaterial.mockResolvedValue({
			candidate: {
				id: "aws:default",
				source: "aws",
				profileName: "default",
				displayName: "Imported default",
				provider: "cloudflare-r2",
			},
			secret: {
				accessKeyId: " AKIA ",
				secretAccessKey: " secret ",
				sessionExpiresAt: " 2026-06-08T12:00:00.000Z ",
			},
		});

		registerIpc(context);
		const handler = getIpcHandler("import:connection");

		await handler({}, "aws:default");

		expect(configStore.upsertConnection).toHaveBeenCalledWith({
			displayName: "Imported default",
			provider: "cloudflare-r2",
			endpoint: "https://<account-id>.r2.cloudflarestorage.com",
			region: "auto",
			addressing: "path",
			skipTlsVerify: false,
			acceptedHttpWarning: false,
			acceptedTlsWarning: false,
			pinnedBuckets: [],
			secret: normalizedSecret,
			acceptPlaintextStorage: false,
		});
		expect(secretStore.saveSecret).toHaveBeenCalledWith(connection, normalizedSecret, {
			allowPlaintextFallback: false,
		});
		expect(context.broadcast).toHaveBeenCalled();
	});

	it("imports a profile whose region is blank with the provider's default region", async () => {
		const { registerIpc } = await import("./ipc.js");
		const { context, configStore } = createImportConnectionIpcContext({
			upsertConnectionResult: { id: "conn" as ConnectionId },
		});
		importersMock.loadImportMaterial.mockResolvedValue({
			candidate: {
				id: "aws:r2",
				source: "aws",
				profileName: "r2",
				displayName: "AWS r2",
				provider: "cloudflare-r2",
				endpoint: "https://account.r2.cloudflarestorage.com",
				region: "",
				hasSecret: true,
			},
			secret: { accessKeyId: "AKIA", secretAccessKey: "secret" },
		});

		registerIpc(context);
		await getIpcHandler("import:connection")({}, "aws:r2");

		expect(configStore.upsertConnection).toHaveBeenCalledWith(
			expect.objectContaining({ provider: "cloudflare-r2", region: "auto" }),
		);
	});
});
