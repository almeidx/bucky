import { act, render, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type { CommandId } from "../../../shared/commands.js";
import { createObjectKey } from "../../../shared/modelCreateObject.js";
import { makeObjectRow } from "../../../shared/modelObjectRows.js";
import { appStateAfterTabClose } from "../../../shared/modelTabState.js";
import type { AppState, BrowseTabState, ConnectionId, OperationId, RendererSnapshot } from "../../../shared/types.js";
import { loadThemeMode, themeModeStore } from "../state/themeModeStore.js";
import { makeSnapshot, makeState } from "./appTestFixtures.js";

/* oxlint-disable vitest/require-mock-type-parameters */

const nativeGetBoundingClientRect = Element.prototype.getBoundingClientRect;

export function installAppTestHooks(): void {
	beforeEach(() => {
		Object.defineProperty(window, "localStorage", {
			configurable: true,
			value: makeLocalStorage(),
		});
		document.documentElement.removeAttribute("data-theme");
		document.documentElement.classList.remove("dark");
		document.documentElement.style.colorScheme = "";
		Object.defineProperty(window, "matchMedia", {
			configurable: true,
			value: vi.fn((media: string): MediaQueryList => ({
				addEventListener: vi.fn(),
				addListener: vi.fn(),
				dispatchEvent: vi.fn(() => true),
				matches: media === "(min-width: 1280px)",
				media,
				onchange: null,
				removeEventListener: vi.fn(),
				removeListener: vi.fn(),
			})),
		});
		Object.defineProperty(globalThis, "ResizeObserver", {
			configurable: true,
			value: class ResizeObserver {
				disconnect(): void {}
				observe(): void {}
				unobserve(): void {}
			},
		});
		Object.defineProperty(Element.prototype, "getAnimations", {
			configurable: true,
			value: () => [],
		});
		Object.defineProperty(Element.prototype, "getBoundingClientRect", {
			configurable: true,
			value(this: Element): DOMRect {
				if (this.getAttribute("data-slot") === "resizable-panel-group") {
					return new DOMRect(0, 0, 1_184, 1_000);
				}
				if (this.getAttribute("data-slot") === "resizable-handle") {
					return new DOMRect(10_000, 0, 1, 1_000);
				}
				return nativeGetBoundingClientRect.call(this);
			},
		});
		Object.defineProperty(Element.prototype, "scrollIntoView", {
			configurable: true,
			value: () => undefined,
		});
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText: vi.fn() },
		});
	});

	// Unmounting and the store reset happen in the setup file's hook, which runs after this one.
	afterEach(() => {
		Object.defineProperty(Element.prototype, "getBoundingClientRect", {
			configurable: true,
			value: nativeGetBoundingClientRect,
		});
	});
}

export async function renderWithMockApi(
	options: {
		config?: Partial<RendererSnapshot["config"]>;
		capabilities?: Partial<RendererSnapshot["capabilities"]>;
		appState?: AppState;
		state?: Partial<BrowseTabState>;
		diagnostics?: RendererSnapshot["diagnostics"];
		transfers?: RendererSnapshot["transfers"];
		api?: Partial<BuckyApi>;
		strictMode?: boolean;
	} = {},
): Promise<{ api: BuckyApi }> {
	const state = options.appState ?? makeState(options.state);
	const snapshot = makeSnapshot(state);
	snapshot.config = {
		...snapshot.config,
		...options.config,
	};
	snapshot.capabilities = {
		...snapshot.capabilities,
		...options.capabilities,
	};
	snapshot.diagnostics = options.diagnostics ?? snapshot.diagnostics;
	snapshot.transfers = options.transfers ?? snapshot.transfers;
	const api = installMockApi(snapshot, options.api);
	const { default: App } = await import("../App.js");
	themeModeStore.setState(() => loadThemeMode());
	render(
		options.strictMode ? (
			<StrictMode>
				<App />
			</StrictMode>
		) : (
			<App />
		),
	);
	return { api };
}

/**
 * Installs a mock preload bridge as `window.bucky` without rendering the app,
 * for tests that call action functions directly against the real stores.
 */
export function installMockApi(
	snapshot: RendererSnapshot = makeSnapshot(makeState()),
	overrides: Partial<BuckyApi> = {},
): BuckyApi {
	const api = { ...makeApi(snapshot), ...overrides } as BuckyApi;
	Object.defineProperty(window, "bucky", { configurable: true, value: api });
	return api;
}

export async function emitNativeMenuCommand(api: BuckyApi, command: CommandId): Promise<void> {
	let listener: ((command: CommandId) => void) | undefined;
	await waitFor(() => {
		listener = vi.mocked(api.onNativeMenuCommand).mock.calls.at(-1)?.[0];
		expect(listener).toBeDefined();
	});
	await act(async () => {
		listener?.(command);
		await Promise.resolve();
	});
}

function makeApi(snapshot: RendererSnapshot): BuckyApi {
	const context = createAppTestApiContext(snapshot);
	return {
		...makeConfigApiMocks(context),
		...makeObjectApiMocks(),
		...makeOperationApiMocks(),
		...makeStateApiMocks(context),
	};
}

interface AppTestApiContext {
	readonly snapshot: RendererSnapshot;
	currentSnapshot: () => RendererSnapshot;
	getCurrentState: () => AppState;
	setCurrentState: (next: AppState) => void;
}

function createAppTestApiContext(snapshot: RendererSnapshot): AppTestApiContext {
	let currentState = snapshot.state;
	return {
		snapshot,
		currentSnapshot: () => ({
			...snapshot,
			state: currentState,
		}),
		getCurrentState: () => currentState,
		setCurrentState: (next) => {
			currentState = next;
		},
	};
}

function makeConfigApiMocks(
	context: AppTestApiContext,
): Pick<
	BuckyApi,
	| "snapshot"
	| "providers"
	| "capabilities"
	| "createConnection"
	| "updateConnection"
	| "removeConnection"
	| "importCandidates"
	| "importConnection"
	| "testConnection"
	| "listBuckets"
	| "deleteBucket"
	| "rememberBucketRegion"
> {
	return {
		snapshot: vi.fn<BuckyApi["snapshot"]>(async () => context.currentSnapshot()),
		providers: vi.fn<BuckyApi["providers"]>(async () => []),
		capabilities: vi.fn<BuckyApi["capabilities"]>(async () => context.snapshot.capabilities),
		createConnection: vi.fn<BuckyApi["createConnection"]>(async (input) => {
			const createdAt = "2026-06-06T00:00:00.000Z";
			context.snapshot.config = {
				...context.snapshot.config,
				connections: [
					...context.snapshot.config.connections,
					{
						id: `conn_created_${context.snapshot.config.connections.length + 1}` as ConnectionId,
						displayName: input.displayName,
						provider: input.provider,
						endpoint: input.endpoint,
						region: input.region,
						addressing: input.addressing,
						maskedAccessKeyId: maskAccessKeyForTest(input.secret.accessKeyId),
						customCaBundlePath: input.customCaBundlePath,
						skipTlsVerify: input.skipTlsVerify,
						acceptedHttpWarning: input.acceptedHttpWarning,
						acceptedTlsWarning: input.acceptedTlsWarning,
						pinnedBuckets: input.pinnedBuckets,
						bucketRegions: {},
						status: "unverified",
						secretStorage: "keyring",
						createdAt,
						updatedAt: createdAt,
					},
				],
			};
			return context.currentSnapshot();
		}),
		updateConnection: vi.fn<BuckyApi["updateConnection"]>(async (input) => {
			context.snapshot.config = {
				...context.snapshot.config,
				connections: context.snapshot.config.connections.map((connection) =>
					connection.id === input.id ? { ...connection, ...input } : connection,
				),
			};
			return context.currentSnapshot();
		}),
		removeConnection: vi.fn<BuckyApi["removeConnection"]>(async (id) => {
			context.snapshot.config = {
				...context.snapshot.config,
				connections: context.snapshot.config.connections.filter((connection) => connection.id !== id),
			};
			return context.currentSnapshot();
		}),
		importCandidates: vi.fn<BuckyApi["importCandidates"]>(async () => []),
		importConnection: vi.fn<BuckyApi["importConnection"]>(async () => context.currentSnapshot()),
		testConnection: vi.fn<BuckyApi["testConnection"]>(async (id) => {
			const result = {
				ok: true,
				checkedAt: "2026-06-06T00:00:00.000Z",
				message: "Connected. 1 bucket(s) visible or pinned.",
			};
			context.snapshot.config = {
				...context.snapshot.config,
				connections: context.snapshot.config.connections.map((connection) =>
					connection.id === id
						? {
								...connection,
								status: "verified",
								lastValidation: result,
							}
						: connection,
				),
			};
			return result;
		}),
		listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => [
			{
				name: "example-backups",
				status: "verified",
				manuallyPinned: false,
			},
		]),
		deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(async () => undefined),
		rememberBucketRegion: vi.fn<BuckyApi["rememberBucketRegion"]>(async (rememberedConnectionId, bucket, region) => {
			context.snapshot.config = {
				...context.snapshot.config,
				connections: context.snapshot.config.connections.map((connection) =>
					connection.id === rememberedConnectionId
						? {
								...connection,
								bucketRegions: {
									...connection.bucketRegions,
									[bucket]: region,
								},
							}
						: connection,
				),
			};
			return context.currentSnapshot();
		}),
	};
}

function maskAccessKeyForTest(accessKeyId: string): string {
	return accessKeyId.length <= 8
		? "*".repeat(accessKeyId.length)
		: `${accessKeyId.slice(0, 4)}...${accessKeyId.slice(-4)}`;
}

function makeObjectApiMocks(): Pick<
	BuckyApi,
	| "bucketVersioning"
	| "listPrefix"
	| "cancelListPrefixRequest"
	| "calculateFolderSize"
	| "createObject"
	| "directJump"
	| "headObject"
	| "preview"
	| "cancelPreviewRequest"
	| "presign"
> {
	return {
		bucketVersioning: vi.fn<BuckyApi["bucketVersioning"]>(async () => undefined),
		listPrefix: vi.fn<BuckyApi["listPrefix"]>(async () => ({
			bucket: "example-backups",
			prefix: "",
			rows: [
				{
					id: "prefix:configs/",
					type: "prefix",
					key: "configs/",
					displayName: "configs",
				},
				{
					id: "object:manifest.json",
					type: "object",
					key: "manifest.json",
					displayName: "manifest.json",
					size: 3481,
					lastModified: "2026-06-05T03:15:00.000Z",
					storageClass: "Standard",
					contentType: "application/json",
				},
				{
					id: "object:README.md",
					type: "object",
					key: "README.md",
					displayName: "README.md",
					size: 1200,
					lastModified: "2026-03-12T10:00:00.000Z",
					storageClass: "Standard",
					contentType: "text/markdown",
				},
			],
			isTruncated: false,
			loadedCount: 3,
			statusMessage: "End of prefix.",
		})),
		cancelListPrefixRequest: vi.fn<BuckyApi["cancelListPrefixRequest"]>(),
		calculateFolderSize: vi.fn<BuckyApi["calculateFolderSize"]>(async (input) => ({
			bucket: input.bucket,
			prefix: input.prefix,
			objectCount: 0,
			totalBytes: 0,
		})),
		createObject: vi.fn<BuckyApi["createObject"]>(async (input) => {
			const key = createObjectKey(input.prefix, input.name, input.kind);
			return makeObjectRow({
				key,
				prefix: input.prefix,
				type: input.kind === "folder" ? "prefix" : "object",
				size: 0,
				contentType: input.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
			});
		}),
		directJump: vi.fn<BuckyApi["directJump"]>(async () => ({
			bucket: "example-backups",
			prefix: "configs/",
			treatedAs: "prefix",
			rows: {
				bucket: "example-backups",
				prefix: "configs/",
				rows: [
					{
						id: "object:configs/app.json",
						type: "object",
						key: "configs/app.json",
						displayName: "app.json",
						size: 100,
					},
				],
				isTruncated: false,
				loadedCount: 1,
				statusMessage: "End of prefix.",
			},
		})),
		headObject: vi.fn<BuckyApi["headObject"]>(async (_connectionId, _bucket, _key, includeTags = false) => ({
			bucket: "example-backups",
			key: "manifest.json",
			escapedKey: "manifest.json",
			s3Uri: "s3://example-backups/manifest.json",
			size: 3481,
			lastModified: "2026-06-05T03:15:00.000Z",
			etag: "3fb17d47-1",
			checksum: { sha256: "abc123" },
			storageClass: "Standard",
			contentType: "application/json",
			contentDisposition: "",
			contentEncoding: "",
			cacheControl: "",
			metadata: { owner: "ops" },
			tags: includeTags ? { env: "prod", team: "platform" } : undefined,
			detectedRegion: "us-east-1",
		})),
		preview: vi.fn<BuckyApi["preview"]>(async () => ({
			kind: "json",
			title: "manifest.json",
			contentType: "application/json",
			bytesFetched: 18,
			text: '{\n  "ok": true\n}',
		})),
		cancelPreviewRequest: vi.fn<BuckyApi["cancelPreviewRequest"]>(),
		presign: vi.fn<BuckyApi["presign"]>(async () => ({
			url: "https://signed.example.test",
			expiresInSeconds: 900,
			warnings: [],
		})),
	};
}

function makeOperationApiMocks(): Pick<
	BuckyApi,
	| "startDownload"
	| "startUpload"
	| "startDelete"
	| "startRename"
	| "startTagEdit"
	| "startMetadataRewrite"
	| "cancelTransfer"
	| "retryTransfer"
	| "exportOperationReport"
	| "cancelOperation"
	| "retryOperation"
	| "chooseDirectory"
	| "chooseSavePath"
	| "chooseUploadPaths"
	| "droppedFilePaths"
	| "localPathExists"
	| "revealPath"
	| "openPath"
> {
	return {
		startDownload: vi.fn<BuckyApi["startDownload"]>(),
		startUpload: vi.fn<BuckyApi["startUpload"]>(),
		startDelete: vi.fn<BuckyApi["startDelete"]>(),
		startRename: vi.fn<BuckyApi["startRename"]>(),
		startTagEdit: vi.fn<BuckyApi["startTagEdit"]>(),
		startMetadataRewrite: vi.fn<BuckyApi["startMetadataRewrite"]>(),
		cancelTransfer: vi.fn<BuckyApi["cancelTransfer"]>(),
		retryTransfer: vi.fn<BuckyApi["retryTransfer"]>(async () => ({
			id: "op_retry" as OperationId,
			kind: "download",
			status: "queued",
			createdAt: "2026-06-06T00:00:00.000Z",
			updatedAt: "2026-06-06T00:00:00.000Z",
			summary: "Retry queued.",
			itemCount: 0,
			succeeded: 0,
			failed: 0,
			canceled: 0,
			details: [],
		})),
		exportOperationReport: vi.fn<BuckyApi["exportOperationReport"]>(async () => undefined),
		cancelOperation: vi.fn<BuckyApi["cancelOperation"]>(),
		retryOperation: vi.fn<BuckyApi["retryOperation"]>(async () => ({
			id: "op_retry_operation" as OperationId,
			kind: "rename",
			status: "queued",
			createdAt: "2026-06-06T00:00:00.000Z",
			updatedAt: "2026-06-06T00:00:00.000Z",
			summary: "Retry queued.",
			itemCount: 0,
			succeeded: 0,
			failed: 0,
			canceled: 0,
			details: [],
		})),
		chooseDirectory: vi.fn<BuckyApi["chooseDirectory"]>(async () => "/tmp/bucky-downloads"),
		chooseSavePath: vi.fn<BuckyApi["chooseSavePath"]>(async () => "/tmp/bucky-downloads/custom-manifest.json"),
		chooseUploadPaths: vi.fn<BuckyApi["chooseUploadPaths"]>(async () => [
			{ path: "/tmp/bucky-uploads/manifest.json", kind: "file" },
		]),
		droppedFilePaths: vi.fn<BuckyApi["droppedFilePaths"]>(async (files) =>
			files.map((file) => ({ path: file.name, kind: "file" })),
		),
		localPathExists: vi.fn<BuckyApi["localPathExists"]>(async () => false),
		revealPath: vi.fn<BuckyApi["revealPath"]>(),
		openPath: vi.fn<BuckyApi["openPath"]>(),
	};
}

function makeStateApiMocks(
	context: AppTestApiContext,
): Pick<
	BuckyApi,
	| "setDownloadPreferences"
	| "setRowSoftCeiling"
	| "setVerboseLogging"
	| "updateTab"
	| "closeTab"
	| "setLayout"
	| "setNativeMenuState"
	| "onTransfersChanged"
	| "onReportsChanged"
	| "onSnapshotChanged"
	| "onNativeMenuCommand"
> {
	return {
		setDownloadPreferences: vi.fn<BuckyApi["setDownloadPreferences"]>(async (directory, alwaysAsk) => {
			context.snapshot.config = {
				...context.snapshot.config,
				defaultDownloadDirectory: directory,
				alwaysAskDownloadDirectory: alwaysAsk,
			};
			return context.currentSnapshot();
		}),
		setRowSoftCeiling: vi.fn<BuckyApi["setRowSoftCeiling"]>(async (ceiling) => {
			context.snapshot.config = {
				...context.snapshot.config,
				rowSoftCeiling: ceiling,
			};
			return context.currentSnapshot();
		}),
		setVerboseLogging: vi.fn<BuckyApi["setVerboseLogging"]>(async (verbose) => {
			context.snapshot.config = {
				...context.snapshot.config,
				verboseLogging: verbose,
			};
			return context.currentSnapshot();
		}),
		updateTab: vi.fn<BuckyApi["updateTab"]>(async (tab) => {
			const currentState = context.getCurrentState();
			const tabs = currentState.tabs.some((item) => item.id === tab.id)
				? currentState.tabs.map((item) => (item.id === tab.id ? tab : item))
				: [...currentState.tabs, tab];
			const nextState = {
				...currentState,
				activeTabId: tab.id,
				tabs,
			};
			context.setCurrentState(nextState);
			return nextState;
		}),
		closeTab: vi.fn<BuckyApi["closeTab"]>(async (closedTabId) => {
			const currentState = context.getCurrentState();
			const nextState = appStateAfterTabClose(currentState, closedTabId);
			context.setCurrentState(nextState);
			return nextState;
		}),
		setLayout: vi.fn<BuckyApi["setLayout"]>(async (layout) => {
			const nextState = {
				...context.getCurrentState(),
				layout,
			};
			context.setCurrentState(nextState);
			return nextState;
		}),
		setNativeMenuState: vi.fn<BuckyApi["setNativeMenuState"]>(),
		onTransfersChanged: vi.fn<BuckyApi["onTransfersChanged"]>(() => () => undefined),
		onReportsChanged: vi.fn<BuckyApi["onReportsChanged"]>(() => () => undefined),
		onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>(() => () => undefined),
		onNativeMenuCommand: vi.fn<BuckyApi["onNativeMenuCommand"]>(() => () => undefined),
	};
}

function makeLocalStorage(): Storage {
	const values = new Map<string, string>();
	return {
		get length() {
			return values.size;
		},
		clear: vi.fn(() => values.clear()),
		getItem: vi.fn((key: string) => values.get(key) ?? null),
		key: vi.fn((index: number) => Array.from(values.keys())[index] ?? null),
		removeItem: vi.fn((key: string) => values.delete(key)),
		setItem: vi.fn((key: string, value: string) => values.set(key, value)),
	};
}
