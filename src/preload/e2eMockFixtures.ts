import { END_OF_PREFIX_STATUS } from "../shared/constants.js";
import { operationFinishedSummary } from "../shared/modelOperationText.js";
import type {
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	HeadObjectDetails,
	ImportCandidate,
	ListPrefixInput,
	ListPrefixResult,
	ObjectRow,
	OperationId,
	OperationReport,
	PresignResult,
	PreviewRequest,
	PreviewResult,
	RendererSnapshot,
	TabId,
	TransferId,
	TransferItem,
} from "../shared/types.js";

/**
 * Every switch an E2E launch can set to pick a mock fixture. They only take effect when the
 * preload runs with `BUCKY_E2E_MOCK=1` and `NODE_ENV=test`.
 */
export interface E2eMockEnv {
	/** `1`: no connections, and restored tabs have no connection or bucket. */
	BUCKY_E2E_EMPTY_SHELL?: string;
	/** `1`: two restored tabs, a stale restored selection, and the transfer-stress activity. */
	BUCKY_E2E_SESSION_RESTORE?: string;
	/** `1`: twelve transfers and four reports; `large`: 1,200 failed transfers. */
	BUCKY_E2E_TRANSFER_STRESS?: string;
	/** `1`: the connection uses HTTP with TLS verification off, plus one runtime warning. */
	BUCKY_E2E_WARNING_STACK?: string;
	/** `1`: capabilities report no keyring, so secrets need plaintext consent. */
	BUCKY_E2E_KEYRING_UNAVAILABLE?: string;
	/** `1`: the bucket list starts with a 63-character bucket name. */
	BUCKY_E2E_LONG_BUCKET_NAME?: string;
	/** `1`: one 2,000-row listing; `paged`: the same rows in two delayed pages of 1,000. */
	BUCKY_E2E_LARGE_LIST?: string;
	/** `1`: three importable profiles exist (AWS, rclone over HTTP, rclone without a secret). */
	BUCKY_E2E_IMPORT_PROFILES?: string;
	/** Milliseconds to hold each import scan. */
	BUCKY_E2E_IMPORT_SCAN_DELAY_MS?: string;
	/** `1`: the first import scan fails. */
	BUCKY_E2E_IMPORT_SCAN_FAILURE_ONCE?: string;
	/** Milliseconds to hold each profile import. */
	BUCKY_E2E_IMPORT_DELAY_MS?: string;
	/** Milliseconds to hold each prefix listing. */
	BUCKY_E2E_RESTORE_DELAY_MS?: string;
	/** `1`: the first prefix listing fails with a region mismatch. */
	BUCKY_E2E_REGION_MISMATCH_ONCE?: string;
	/** `1`: the first direct jump fails with a region mismatch. */
	BUCKY_E2E_DIRECT_JUMP_REGION_MISMATCH_ONCE?: string;
	/** Region named by the region-mismatch failures; defaults to `eu-west-1`. */
	BUCKY_E2E_DETECTED_REGION?: string;
	/** Milliseconds to hold each bucket-region save. */
	BUCKY_E2E_REGION_SAVE_DELAY_MS?: string;
	/** `1`: the first bucket-region save fails. */
	BUCKY_E2E_REGION_SAVE_FAILURE_ONCE?: string;
	/** Milliseconds to hold each bucket deletion. */
	BUCKY_E2E_DELETE_BUCKET_DELAY_MS?: string;
	/** `1`: the first bucket deletion fails as not empty. */
	BUCKY_E2E_DELETE_BUCKET_FAILURE_ONCE?: string;
	/**
	 * `1`: the first snapshot fails, and later ones wait for `E2E_STARTUP_RECOVERY_EVENT` on the
	 * document.
	 */
	BUCKY_E2E_STARTUP_FAILURE_ONCE?: string;
	/** `1`: `preload/index.ts` holds the first snapshot until main sends `E2E_BOOT_RELEASE_CHANNEL`. */
	BUCKY_E2E_HOLD_BOOT?: string;
}

export const e2eMockEnv: E2eMockEnv = process.env;

export const E2E_STARTUP_RECOVERY_EVENT = "bucky:e2e:startup-recovery";

export const e2eTimestamp = "2026-06-06T00:00:00.000Z";
export const e2eConnectionName = "AWS";
export const e2eMaskedAccessKeyId = "AKIA...E2E";
export const e2eBucket = "example-backups";
export const e2eSecondBucket = "marketplace-assets";
export const e2eRestoredBucket = "db-snapshots";
export const e2eRestoredPrefix = "nightly/";
export const e2eLongBucketName = "a".repeat(63);
export const e2eManifestKey = "manifest.json";
export const e2eReadmeKey = "README.md";
export const e2eLargeListRowCount = 2_000;
export const e2eImportProfileNames = {
	aws: "Imported production",
	rclone: "Local MinIO",
	unavailable: "Archive profile",
} as const;

const e2eConnectionId = "conn_e2e" as ConnectionId;
const e2eTabId = "tab_e2e" as TabId;
const e2eObjectTimestamp = "2026-06-05T03:15:00.000Z";

export const e2eObjectRows: ObjectRow[] = [
	{ id: "prefix:configs/", type: "prefix", key: "configs/", displayName: "configs", size: 61_440 },
	{ id: "prefix:database/", type: "prefix", key: "database/", displayName: "database", size: 10_951_162_880 },
	{ id: "prefix:volumes/", type: "prefix", key: "volumes/", displayName: "volumes", size: 32_444_071_444 },
	{
		id: `object:${e2eManifestKey}`,
		type: "object",
		key: e2eManifestKey,
		displayName: e2eManifestKey,
		size: 3481,
		lastModified: e2eObjectTimestamp,
		storageClass: "Standard",
		contentType: "application/json",
	},
	{
		id: `object:${e2eReadmeKey}`,
		type: "object",
		key: e2eReadmeKey,
		displayName: e2eReadmeKey,
		size: 1200,
		lastModified: "2026-03-12T10:00:00.000Z",
		storageClass: "Standard",
		contentType: "text/markdown",
	},
];

export const e2ePresignResult: PresignResult = {
	url: `https://signed.example.test/${e2eManifestKey}`,
	expiresInSeconds: 900,
	warnings: [],
};

export function makeInitialSnapshot(): { reports: OperationReport[]; snapshot: RendererSnapshot } {
	const firstRun = e2eMockEnv.BUCKY_E2E_EMPTY_SHELL === "1";
	const sessionRestore = e2eMockEnv.BUCKY_E2E_SESSION_RESTORE === "1";
	const warningStack = e2eMockEnv.BUCKY_E2E_WARNING_STACK === "1";
	const transferStress = e2eMockEnv.BUCKY_E2E_TRANSFER_STRESS;
	const activity =
		transferStress === "1" || transferStress === "large" || sessionRestore
			? makeTransferStressActivity(transferStress === "large")
			: { reports: [], transfers: [] };
	const activeTab: BrowseTabState = {
		id: e2eTabId,
		connectionId: e2eConnectionId,
		bucket: e2eBucket,
		prefix: "",
		filterText: "",
		selectedKeys: [],
		loaded: false,
	};
	const tabs: BrowseTabState[] = sessionRestore
		? [
				{
					...activeTab,
					id: "tab_e2e_archive" as TabId,
					bucket: e2eRestoredBucket,
					prefix: e2eRestoredPrefix,
					filterText: "sql",
				},
				{
					...activeTab,
					selectedKeys: [e2eReadmeKey, "missing-from-provider.txt"],
					selectedRowIds: [`object:${e2eReadmeKey}`, "object:missing-from-provider.txt"],
				},
			]
		: [activeTab];

	return {
		reports: activity.reports,
		snapshot: {
			config: {
				schemaVersion: 1,
				rowSoftCeiling: 250_000,
				alwaysAskDownloadDirectory: false,
				verboseLogging: false,
				connections: firstRun
					? []
					: [
							{
								id: e2eConnectionId,
								displayName: e2eConnectionName,
								provider: "aws-s3",
								endpoint: warningStack ? "http://127.0.0.1:9000" : "https://s3.amazonaws.com",
								region: "us-east-1",
								addressing: "virtual",
								maskedAccessKeyId: e2eMaskedAccessKeyId,
								skipTlsVerify: warningStack,
								acceptedHttpWarning: !warningStack,
								acceptedTlsWarning: false,
								pinnedBuckets: [e2eBucket],
								bucketRegions: {},
								status: "verified",
								secretStorage: "safe-storage",
								createdAt: e2eTimestamp,
								updatedAt: e2eTimestamp,
							},
						],
			},
			state: {
				schemaVersion: 1,
				activeTabId: e2eTabId,
				tabs: firstRun ? tabs.map(({ bucket: _bucket, connectionId: _connectionId, ...tab }) => tab) : tabs,
				layout: {
					inspectorOpen: true,
					transferDrawerOpen: true,
					diagnosticsOpen: false,
				},
				recentReports: sessionRestore ? activity.reports : [],
			},
			capabilities: {
				keyringAvailable: e2eMockEnv.BUCKY_E2E_KEYRING_UNAVAILABLE !== "1",
				importAwsReadable: true,
				importRcloneReadable: e2eMockEnv.BUCKY_E2E_IMPORT_PROFILES === "1",
				desktopIntegration: "electron-shell",
				warnings: warningStack
					? [
							{
								kind: "runtime",
								message:
									"The desktop integration provider is unavailable, so file and folder actions will continue through the Electron shell fallback until the system portal responds again. Open operations remain available, but desktop-native dialogs may behave differently.",
							},
						]
					: [],
			},
			diagnostics: [
				{
					id: "diag_e2e_list",
					at: e2eTimestamp,
					connectionId: e2eConnectionId,
					bucket: e2eBucket,
					operation: "list-prefix",
					endpoint: "https://s3.amazonaws.com",
					region: "us-east-1",
					httpStatus: 403,
					providerRequestId: "REQ-E2E-LIST",
					retryCount: 1,
					durationMs: 18,
					message: "The provider denied list prefix.",
					raw: '{"Authorization":"[REDACTED]","X-Amz-Signature":"[REDACTED]"}',
				},
			],
			transfers: activity.transfers,
		},
	};
}

export function makeBuckets(): BucketSummary[] {
	const names = [e2eBucket, e2eSecondBucket, "municipal-data", e2eRestoredBucket, "static-cdn", "tf-state"];
	if (e2eMockEnv.BUCKY_E2E_LONG_BUCKET_NAME === "1") {
		names.unshift(e2eLongBucketName);
	}
	return names.map((name) => ({ name, status: "verified", manuallyPinned: false }));
}

export function makeListPrefixResult(input: ListPrefixInput): ListPrefixResult {
	const largeList = e2eMockEnv.BUCKY_E2E_LARGE_LIST;
	if (largeList !== "1" && largeList !== "paged") {
		return {
			bucket: input.bucket,
			prefix: input.prefix,
			rows: e2eObjectRows,
			isTruncated: false,
			loadedCount: e2eObjectRows.length,
			statusMessage: END_OF_PREFIX_STATUS,
		};
	}
	const paged = largeList === "paged";
	const startIndex = paged && input.continuationToken === "large-page-2" ? 1_000 : 0;
	const endIndex = paged ? startIndex + 1_000 : e2eLargeListRowCount;
	const isTruncated = endIndex < e2eLargeListRowCount;
	return {
		bucket: input.bucket,
		prefix: input.prefix,
		rows: Array.from({ length: endIndex - startIndex }, (_row, pageIndex) => {
			const index = startIndex + pageIndex;
			const paddedIndex = String(index + 1).padStart(4, "0");
			return {
				id: `object:large/object-${paddedIndex}.json`,
				type: "object",
				key: `large/object-${paddedIndex}.json`,
				displayName: `object-${paddedIndex}.json`,
				size: 1024 + index,
				lastModified: e2eObjectTimestamp,
				storageClass: "Standard",
				contentType: "application/json",
			};
		}),
		continuationToken: isTruncated ? "large-page-2" : undefined,
		isTruncated,
		loadedCount: endIndex,
		statusMessage: isTruncated ? "More rows available." : END_OF_PREFIX_STATUS,
	};
}

export function makeHeadObjectDetails(bucket: string, key: string): HeadObjectDetails {
	return {
		bucket,
		key,
		escapedKey: encodeURIComponent(key),
		s3Uri: `s3://${bucket}/${key}`,
		size: 3481,
		lastModified: e2eObjectTimestamp,
		etag: "3fb17d47-1",
		storageClass: "Standard",
		contentType: "application/json",
		contentDisposition: "",
		contentEncoding: "",
		cacheControl: "",
		metadata: {},
		tags: { env: "prod", team: "platform" },
	};
}

export function makePreviewResult(request: PreviewRequest): PreviewResult {
	return {
		kind: "json",
		title: request.key,
		contentType: "application/json",
		bytesFetched: 64,
		text: '{\n  "status": "ok"\n}',
	};
}

export function makeImportCandidates(): ImportCandidate[] {
	if (e2eMockEnv.BUCKY_E2E_IMPORT_PROFILES !== "1") {
		return [];
	}
	return [
		{
			id: "aws:e2e-production",
			source: "aws",
			profileName: "production",
			displayName: e2eImportProfileNames.aws,
			provider: "aws-s3",
			endpoint: "https://s3.amazonaws.com/RAW_AWS_PATH?opaque=RAW_AWS_QUERY#RAW_AWS_FRAGMENT",
			region: "us-east-1",
			addressing: "virtual",
			maskedAccessKeyId: "AKIA...PORT",
			hasSecret: true,
		},
		{
			id: "rclone:e2e-local",
			source: "rclone",
			profileName: "local",
			displayName: e2eImportProfileNames.rclone,
			provider: "minio",
			endpoint: "http://127.0.0.1:9000/RAW_RCLONE_PATH?opaque=RAW_RCLONE_QUERY",
			region: "us-east-1",
			addressing: "path",
			maskedAccessKeyId: "MINI...PORT",
			hasSecret: true,
			requiresHttpWarning: true,
		},
		{
			id: "rclone:e2e-missing",
			source: "rclone",
			profileName: "archive",
			displayName: e2eImportProfileNames.unavailable,
			provider: "cloudflare-r2",
			maskedAccessKeyId: "R2KE...PORT",
			hasSecret: false,
			unavailableReason: "The profile has no readable secret key.",
		},
	];
}

export function makeQueuedReport(kind: OperationReport["kind"], summary: string, sequence: number): OperationReport {
	return {
		id: `op_e2e_${kind}_${sequence}` as OperationId,
		kind,
		status: "queued",
		createdAt: e2eTimestamp,
		updatedAt: e2eTimestamp,
		summary,
		itemCount: 1,
		succeeded: 0,
		failed: 0,
		canceled: 0,
		details: [],
	};
}

function makeTransferStressActivity(large: boolean): { reports: OperationReport[]; transfers: TransferItem[] } {
	if (large) {
		return {
			reports: [],
			transfers: Array.from({ length: 1_200 }, (_, index) =>
				makeTransfer(index + 1, "failed", `large/transfer-${index + 1}.bin`),
			),
		};
	}
	return {
		reports: [
			makeStressReport(1, "running", "2 downloads are still running."),
			makeStressReport(2, "failed", "1 download needs attention.", true),
			makeStressReport(3, "succeeded", "Upload completed.", true),
			makeStressReport(4, "canceled", "Delete canceled."),
		],
		transfers: [
			makeTransfer(1, "running", "active/running-01.bin"),
			makeTransfer(2, "running", `active/${"long-unbroken-segment".repeat(16)}.bin`),
			makeTransfer(3, "queued", "active/queued-03.bin"),
			makeTransfer(4, "failed", "active/failed-04.bin"),
			makeTransfer(5, "succeeded", "history/succeeded-05.bin"),
			makeTransfer(6, "succeeded", "history/succeeded-06.bin"),
			makeTransfer(7, "canceled", "history/canceled-07.bin"),
			makeTransfer(8, "skipped", "history/skipped-08.bin"),
			makeTransfer(9, "succeeded", "history/succeeded-09.bin"),
			makeTransfer(10, "canceled", "history/canceled-10.bin"),
			makeTransfer(11, "skipped", "history/skipped-11.bin"),
			makeTransfer(12, "succeeded", "history/last-succeeded-12.bin"),
		],
	};
}

function makeTransfer(sequence: number, status: TransferItem["status"], key: string): TransferItem {
	const completed = status === "succeeded" || status === "canceled" || status === "skipped";
	return {
		id: `transfer_e2e_stress_${sequence}` as TransferId,
		operationId: `op_e2e_stress_${sequence}` as OperationId,
		kind: sequence % 2 === 0 ? "upload" : "download",
		status,
		connectionId: e2eConnectionId,
		bucket: e2eBucket,
		key,
		destination: status === "succeeded" ? `/tmp/bucky-e2e-downloads/${sequence}.bin` : undefined,
		bytesTotal: 10_000,
		bytesDone: status === "running" ? 4_000 : completed ? 10_000 : 0,
		startedAt: e2eTimestamp,
		completedAt: completed ? e2eTimestamp : undefined,
		attempts: status === "failed" ? 2 : 1,
		message: status === "failed" ? "Provider request failed." : "Stress fixture.",
	};
}

function makeStressReport(
	sequence: number,
	status: OperationReport["status"],
	message: string,
	summaryRestatesStatus = false,
): OperationReport {
	const report: OperationReport = {
		id: `op_e2e_stress_report_${sequence}` as OperationId,
		kind: sequence % 2 === 0 ? "download" : "upload",
		status,
		createdAt: e2eTimestamp,
		updatedAt: e2eTimestamp,
		summary: message,
		itemCount: 2,
		succeeded: status === "succeeded" ? 2 : 0,
		failed: status === "failed" ? 1 : 0,
		canceled: status === "canceled" ? 2 : 0,
		details: [
			{
				key: `report/item-${sequence}-a.bin`,
				status: status === "failed" ? "failed" : status === "canceled" ? "canceled" : "succeeded",
				message,
			},
			{
				key: `report/item-${sequence}-b.bin`,
				status: status === "canceled" ? "canceled" : "succeeded",
				message,
			},
		],
		retryable: status === "failed",
	};
	if (summaryRestatesStatus) {
		const skipped = report.itemCount - report.succeeded - report.failed - report.canceled;
		report.summary = operationFinishedSummary(report, "finished", skipped);
	}
	return report;
}
