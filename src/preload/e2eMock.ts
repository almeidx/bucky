import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../shared/constants.js";
import { createObjectKey } from "../shared/modelCreateObject.js";
import { makeObjectRow } from "../shared/modelObjectRows.js";
import { maskAccessKey } from "../shared/modelPathHelpers.js";
import { appStateAfterTabClose } from "../shared/modelTabState.js";
import { CUSTOM_PROVIDER_TEMPLATE, PROVIDER_TEMPLATES } from "../shared/providerTemplates.js";
import type {
	AppState,
	ConnectionId,
	CreateConnectionInput,
	ImportCandidate,
	LocalUploadEntry,
	NormalizedError,
	OperationReport,
	ProviderTemplateId,
	RendererConfig,
	RendererConnectionMetadata,
	RendererSnapshot,
	UpdateConnectionInput,
} from "../shared/types.js";
import type { BuckyApi } from "./api.js";
import {
	E2E_STARTUP_RECOVERY_EVENT,
	e2eBucket,
	e2eManifestKey,
	e2eMockEnv,
	e2eObjectRows,
	e2ePresignResult,
	e2eTimestamp,
	makeBuckets,
	makeHeadObjectDetails,
	makeImportCandidates,
	makeInitialSnapshot,
	makeListPrefixResult,
	makePreviewResult,
	makeQueuedReport,
	type E2eMockEnv,
} from "./e2eMockFixtures.js";

export function createE2eMockApi(snapshotReady: Promise<void> = Promise.resolve()): BuckyApi {
	const initial = makeInitialSnapshot();
	let snapshot = initial.snapshot;
	let reports = initial.reports;
	let operationSequence = 0;
	let connectionSequence = 1;
	let startupRecovered = e2eMockEnv.BUCKY_E2E_STARTUP_FAILURE_ONCE !== "1";
	const objectKeys = new Set(e2eObjectRows.map((row) => row.key));
	const importCandidates = makeImportCandidates();
	const raisedFailures = new Set<keyof E2eMockEnv>();
	const reportListeners = new Set<(items: OperationReport[]) => void>();
	const snapshotListeners = new Set<(snapshot: RendererSnapshot) => void>();

	const failsOnce = (variable: keyof E2eMockEnv): boolean => {
		if (e2eMockEnv[variable] !== "1" || raisedFailures.has(variable)) {
			return false;
		}
		raisedFailures.add(variable);
		return true;
	};
	const publish = (next: RendererSnapshot): RendererSnapshot => {
		snapshot = next;
		for (const listener of snapshotListeners) {
			listener(snapshot);
		}
		return snapshot;
	};
	const setConfig = (config: Partial<RendererConfig>): RendererSnapshot =>
		publish({ ...snapshot, config: { ...snapshot.config, ...config } });
	const setState = (state: AppState): AppState => publish({ ...snapshot, state }).state;
	const createConnection = (input: CreateConnectionInput): RendererSnapshot => {
		connectionSequence += 1;
		return setConfig({
			connections: [...snapshot.config.connections, createdConnection(input, connectionSequence)],
		});
	};
	const queueReport = (kind: OperationReport["kind"], summary: string): OperationReport => {
		operationSequence += 1;
		const report = makeQueuedReport(kind, summary, operationSequence);
		reports = [report, ...reports];
		for (const listener of reportListeners) {
			listener([...reports]);
		}
		return report;
	};

	return {
		snapshot: async () => {
			await snapshotReady;
			if (failsOnce("BUCKY_E2E_STARTUP_FAILURE_ONCE")) {
				throw new Error("The saved application state could not be read from disk.");
			}
			if (!startupRecovered) {
				const recovery = Promise.withResolvers<void>();
				document.addEventListener(E2E_STARTUP_RECOVERY_EVENT, () => recovery.resolve(), { once: true });
				await recovery.promise;
				startupRecovered = true;
			}
			return snapshot;
		},
		providers: async () => PROVIDER_TEMPLATES,
		capabilities: async () => snapshot.capabilities,
		createConnection: async (input) => createConnection(input),
		updateConnection: async (input) => {
			if (!snapshot.config.connections.some((connection) => connection.id === input.id)) {
				throw new Error("Connection not found.");
			}
			return setConfig({
				connections: snapshot.config.connections.map((connection) =>
					connection.id === input.id ? updatedConnection(connection, input) : connection,
				),
			});
		},
		removeConnection: async (id) =>
			setConfig({ connections: snapshot.config.connections.filter((connection) => connection.id !== id) }),
		importCandidates: async () => {
			await delayFromEnv("BUCKY_E2E_IMPORT_SCAN_DELAY_MS");
			if (failsOnce("BUCKY_E2E_IMPORT_SCAN_FAILURE_ONCE")) {
				throw new Error("The profile file could not be read.");
			}
			return importCandidates;
		},
		importConnection: async (candidateId, acceptedHttpWarning, acceptPlaintextStorage) => {
			await delayFromEnv("BUCKY_E2E_IMPORT_DELAY_MS");
			const candidate = importCandidates.find((item) => item.id === candidateId);
			if (!candidate) {
				if (e2eMockEnv.BUCKY_E2E_IMPORT_PROFILES !== "1") {
					return snapshot;
				}
				throw new Error("Selected import source has no readable secret material.");
			}
			return createConnection(
				importedConnectionInput(
					candidate,
					acceptedHttpWarning ?? false,
					acceptPlaintextStorage ?? false,
					snapshot.capabilities.keyringAvailable,
				),
			);
		},
		testConnection: async () => ({
			ok: true,
			checkedAt: e2eTimestamp,
			message: "Connected.",
		}),
		listBuckets: async () => makeBuckets(),
		deleteBucket: async () => {
			await delayFromEnv("BUCKY_E2E_DELETE_BUCKET_DELAY_MS");
			if (failsOnce("BUCKY_E2E_DELETE_BUCKET_FAILURE_ONCE")) {
				throw {
					category: "precondition-failed",
					title: "Bucket not empty",
					message: "BucketNotEmpty: the provider found retained S3 data.",
					hint: "Remove all objects, object versions, and delete markers, then retry.",
				} satisfies NormalizedError;
			}
		},
		rememberBucketRegion: async (connectionId, bucket, region) => {
			await delayFromEnv("BUCKY_E2E_REGION_SAVE_DELAY_MS");
			if (failsOnce("BUCKY_E2E_REGION_SAVE_FAILURE_ONCE")) {
				throw new Error("Config store unavailable.");
			}
			return setConfig({
				connections: snapshot.config.connections.map((connection) =>
					connection.id === connectionId
						? { ...connection, bucketRegions: { ...connection.bucketRegions, [bucket]: region } }
						: connection,
				),
			});
		},
		bucketVersioning: async () => undefined,
		listPrefix: async (input) => {
			await delayFromEnv("BUCKY_E2E_RESTORE_DELAY_MS");
			if (failsOnce("BUCKY_E2E_REGION_MISMATCH_ONCE")) {
				throw regionMismatchError();
			}
			if (e2eMockEnv.BUCKY_E2E_LARGE_LIST === "paged" && input.continuationToken) {
				// Long enough for a spec to observe the continuation row while the next page loads.
				await sleep(250);
			}
			return makeListPrefixResult(input);
		},
		createObject: async (request) => {
			const key = createObjectKey(request.prefix, request.name, request.kind);
			if (objectKeys.has(key)) {
				throw {
					category: "precondition-failed",
					title: "Name already exists",
					message: `A ${request.kind === "folder" ? "folder" : "file"} named “${request.name}” already exists in this location.`,
					hint: "Choose a different name. The existing object was not changed.",
				} satisfies NormalizedError;
			}
			objectKeys.add(key);
			return makeObjectRow({
				key,
				prefix: request.prefix,
				type: request.kind === "folder" ? "prefix" : "object",
				size: 0,
				contentType: request.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
			});
		},
		cancelListPrefixRequest: async () => undefined,
		calculateFolderSize: async (input) => ({
			bucket: input.bucket,
			prefix: input.prefix,
			objectCount: 3,
			totalBytes: 12_345,
		}),
		directJump: async () => {
			if (failsOnce("BUCKY_E2E_DIRECT_JUMP_REGION_MISMATCH_ONCE")) {
				throw regionMismatchError();
			}
			return { bucket: e2eBucket, prefix: "", selectedKey: e2eManifestKey, treatedAs: "object" };
		},
		headObject: async (_connectionId, bucket, key) => makeHeadObjectDetails(bucket, key),
		preview: async (request) => makePreviewResult(request),
		cancelPreviewRequest: async () => undefined,
		presign: async () => e2ePresignResult,
		startDownload: async () => queueReport("download", "Download queued."),
		startUpload: async () => queueReport("upload", "Upload queued."),
		startDelete: async () => queueReport("delete", "Delete queued."),
		startRename: async (_connectionId, plan) =>
			plan.operation === "copy" ? queueReport("copy", "Copy queued.") : queueReport("rename", "Rename queued."),
		startTagEdit: async () => queueReport("tag-edit", "Tag update queued."),
		startMetadataRewrite: async () => queueReport("metadata-rewrite", "Metadata rewrite queued."),
		cancelTransfer: async () => undefined,
		retryTransfer: async () => queueReport("download", "Retry queued."),
		cancelOperation: async () => undefined,
		retryOperation: async () => queueReport("rename", "Retry queued."),
		exportOperationReport: async () => undefined,
		setDownloadPreferences: async (directory, alwaysAsk) =>
			setConfig({ defaultDownloadDirectory: directory, alwaysAskDownloadDirectory: alwaysAsk }),
		setRowSoftCeiling: async (ceiling) => setConfig({ rowSoftCeiling: ceiling }),
		setVerboseLogging: async (verbose) => setConfig({ verboseLogging: verbose }),
		chooseDirectory: async () => "/tmp/bucky-e2e-downloads",
		chooseSavePath: async () => `/tmp/bucky-e2e-downloads/${e2eManifestKey}`,
		chooseUploadPaths: async () => [
			{ path: `/tmp/bucky-e2e-uploads/${e2eManifestKey}`, kind: "file" },
			{ path: "/tmp/bucky-e2e-uploads/site", kind: "directory" },
		],
		droppedFilePaths: async (files, items = []) => {
			const entries = new Map<string, LocalUploadEntry>(
				files.map((file) => [file.name, { path: file.name, kind: "file" }]),
			);
			for (const item of items) {
				const file = item.kind === "file" ? item.getAsFile() : null;
				if (!file) {
					continue;
				}
				// Specs drop synthetic items; `buckyE2eUploadKind` marks the ones standing in for folders.
				const isDirectory =
					("buckyE2eUploadKind" in item && item.buckyE2eUploadKind === "directory") ||
					item.webkitGetAsEntry?.()?.isDirectory === true;
				entries.set(file.name, { path: file.name, kind: isDirectory ? "directory" : "file" });
			}
			return Array.from(entries.values());
		},
		localPathExists: async () => false,
		revealPath: async () => undefined,
		openPath: async () => undefined,
		updateTab: async (tab) =>
			setState({
				...snapshot.state,
				activeTabId: tab.id,
				tabs: snapshot.state.tabs.some((item) => item.id === tab.id)
					? snapshot.state.tabs.map((item) => (item.id === tab.id ? tab : item))
					: [...snapshot.state.tabs, tab],
			}),
		closeTab: async (tabId) => setState(appStateAfterTabClose(snapshot.state, tabId)),
		setLayout: async (layout) => setState({ ...snapshot.state, layout }),
		setNativeMenuState: () => undefined,
		onTransfersChanged: (callback) => {
			callback(snapshot.transfers);
			return () => undefined;
		},
		onReportsChanged: (callback) => {
			reportListeners.add(callback);
			callback([...reports]);
			return () => {
				reportListeners.delete(callback);
			};
		},
		onSnapshotChanged: (callback) => {
			snapshotListeners.add(callback);
			return () => {
				snapshotListeners.delete(callback);
			};
		},
		onNativeMenuCommand: () => () => undefined,
	};
}

async function delayFromEnv(variable: keyof E2eMockEnv): Promise<void> {
	const delayMs = Number.parseInt(e2eMockEnv[variable] ?? "", 10);
	if (Number.isFinite(delayMs) && delayMs > 0) {
		await sleep(delayMs);
	}
}

function sleep(milliseconds: number): Promise<void> {
	const { promise, resolve } = Promise.withResolvers<void>();
	setTimeout(resolve, milliseconds);
	return promise;
}

function regionMismatchError(): NormalizedError {
	return {
		category: "region-mismatch",
		title: "Bucket region mismatch",
		message: "The bucket appears to live in a different region.",
		hint: "Use the detected bucket region, then retry.",
		correctRegion: e2eMockEnv.BUCKY_E2E_DETECTED_REGION ?? "eu-west-1",
	};
}

function importedConnectionInput(
	candidate: ImportCandidate,
	acceptedHttpWarning: boolean,
	acceptPlaintextStorage: boolean,
	keyringAvailable: boolean,
): CreateConnectionInput {
	if (!candidate.hasSecret || candidate.unavailableReason) {
		throw new Error("Selected import source has no readable secret material.");
	}
	if (candidate.requiresHttpWarning && !acceptedHttpWarning) {
		throw new Error("Import requires explicit acceptance for an unencrypted HTTP endpoint.");
	}
	if (!keyringAvailable && !acceptPlaintextStorage) {
		throw new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR);
	}
	return {
		displayName: candidate.displayName,
		provider: candidate.provider ?? "custom",
		endpoint: candidate.endpoint ?? "https://s3.example.com",
		region: candidate.region ?? "us-east-1",
		addressing: candidate.addressing ?? "path",
		skipTlsVerify: false,
		acceptedHttpWarning,
		acceptedTlsWarning: false,
		acceptPlaintextStorage,
		pinnedBuckets: [],
		secret: {
			accessKeyId: candidate.source === "aws" ? "AKIA_E2E_IMPORTED" : "MINIO_E2E_IMPORTED",
			secretAccessKey: "RAW_E2E_SECRET",
		},
	};
}

function createdConnection(input: CreateConnectionInput, sequence: number): RendererConnectionMetadata {
	return {
		id: `conn_e2e_${sequence}` as ConnectionId,
		displayName: trimmedString(input.displayName, "Untitled connection"),
		provider: knownProvider(input.provider),
		endpoint: trimmedString(input.endpoint, ""),
		region: trimmedString(input.region, "us-east-1"),
		addressing: input.addressing === "virtual" ? "virtual" : "path",
		maskedAccessKeyId: maskAccessKey(trimmedString(input.secret?.accessKeyId, "")),
		customCaBundlePath: nonBlankString(input.customCaBundlePath),
		skipTlsVerify: input.skipTlsVerify === true,
		acceptedHttpWarning: input.acceptedHttpWarning === true,
		acceptedTlsWarning: input.acceptedTlsWarning === true,
		pinnedBuckets: uniqueTrimmedStrings(input.pinnedBuckets),
		bucketRegions: {},
		status: "unverified",
		secretStorage: "safe-storage",
		createdAt: e2eTimestamp,
		updatedAt: e2eTimestamp,
	};
}

function updatedConnection(
	existing: RendererConnectionMetadata,
	input: UpdateConnectionInput,
): RendererConnectionMetadata {
	const updated: RendererConnectionMetadata = { ...existing, updatedAt: e2eTimestamp };
	if (input.displayName !== undefined) {
		updated.displayName = trimmedString(input.displayName, "Untitled connection");
	}
	if (input.provider !== undefined) {
		updated.provider = knownProvider(input.provider);
	}
	if (input.endpoint !== undefined) {
		updated.endpoint = trimmedString(input.endpoint, "");
	}
	if (input.region !== undefined) {
		updated.region = trimmedString(input.region, "us-east-1");
	}
	if (input.addressing !== undefined) {
		updated.addressing = input.addressing === "virtual" ? "virtual" : "path";
	}
	if (Object.hasOwn(input, "customCaBundlePath")) {
		updated.customCaBundlePath = nonBlankString(input.customCaBundlePath);
	}
	if (input.skipTlsVerify !== undefined) {
		updated.skipTlsVerify = input.skipTlsVerify === true;
	}
	if (input.acceptedHttpWarning !== undefined) {
		updated.acceptedHttpWarning = input.acceptedHttpWarning === true;
	}
	if (input.acceptedTlsWarning !== undefined) {
		updated.acceptedTlsWarning = input.acceptedTlsWarning === true;
	}
	if (input.pinnedBuckets !== undefined) {
		updated.pinnedBuckets = uniqueTrimmedStrings(input.pinnedBuckets);
	}
	if (input.secret) {
		updated.maskedAccessKeyId = maskAccessKey(trimmedString(input.secret.accessKeyId, ""));
	}
	return updated;
}

function trimmedString(value: unknown, fallback: string): string {
	return (typeof value === "string" && value.trim()) || fallback;
}

function nonBlankString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value : undefined;
}

function knownProvider(value: unknown): ProviderTemplateId {
	return PROVIDER_TEMPLATES.find((template) => template.id === value)?.id ?? CUSTOM_PROVIDER_TEMPLATE.id;
}

function uniqueTrimmedStrings(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}
	const items = new Set<string>();
	for (const item of value) {
		if (typeof item === "string" && item.trim()) {
			items.add(item.trim());
		}
	}
	return Array.from(items);
}
