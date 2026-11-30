import type { AppState, BrowseTabState, BucketSummary, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "./dialogSources.js";
import type {
	DownloadDialogState,
	MetadataDialogState,
	RegionMismatchDialogState,
	RenameDialogState,
	UploadDialogState,
} from "./dialogState.js";

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

export const tab: BrowseTabState = {
	id: tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "logs/",
	filterText: "",
	selectedKeys: [],
	loaded: true,
};

export const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "logs/",
};

export const connectionSource: ConnectionDialogSource = { tabId, connectionId };

export const rows: ObjectRow[] = [
	{
		id: "object:logs/manifest.json",
		type: "object",
		key: "logs/manifest.json",
		displayName: "manifest.json",
	},
];

export function tabWith(patch: Partial<BrowseTabState>): BrowseTabState {
	return { ...tab, ...patch };
}

export function makeState(activeTab: BrowseTabState): AppState {
	return {
		schemaVersion: 1,
		activeTabId: activeTab.id,
		tabs: [activeTab],
		layout: {
			inspectorOpen: true,
			transferDrawerOpen: false,
			diagnosticsOpen: false,
		},
		recentReports: [],
	};
}

export function bucketSummary(patch: Partial<BucketSummary> = {}): BucketSummary {
	return {
		name: "example-backups",
		status: "verified",
		manuallyPinned: false,
		...patch,
	};
}

export function downloadDialog(patch: Partial<DownloadDialogState> = {}): DownloadDialogState {
	return {
		kind: "download",
		keys: ["logs/manifest.json"],
		prefixes: [],
		source,
		destination: "/tmp/downloads",
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: false,
		alwaysAsk: false,
		...patch,
	};
}

export function uploadDialog(patch: Partial<UploadDialogState> = {}): UploadDialogState {
	return {
		kind: "upload",
		entries: [{ path: "/tmp/manifest.json", kind: "file" }],
		source,
		prefix: "logs/",
		conflictPolicy: "overwrite",
		...patch,
	};
}

export function metadataDialog(patch: Partial<MetadataDialogState> = {}): MetadataDialogState {
	return {
		kind: "metadata",
		source,
		key: "logs/manifest.json",
		contentType: "application/json",
		contentDisposition: "",
		contentEncoding: "",
		cacheControl: "",
		userMetadata: "owner=ops",
		storageClass: "STANDARD",
		original: {
			contentType: "application/json",
			userMetadata: { owner: "ops" },
		},
		...patch,
	};
}

export function regionDialog(patch: Partial<RegionMismatchDialogState> = {}): RegionMismatchDialogState {
	return {
		kind: "region-mismatch",
		connectionId,
		bucket: "example-backups",
		currentRegion: "us-east-1",
		correctRegion: "us-west-2",
		retryTab: tab,
		retryPath: "s3://example-backups/logs/",
		...patch,
	};
}

export function deleteDialog() {
	return {
		kind: "confirm-delete" as const,
		attemptId: 1,
		keys: ["logs/manifest.json"],
		prefixes: [],
		rows,
		source,
		typed: "",
		versioningStatus: "unversioned" as const,
		plan: {
			level: "plain" as const,
			message: "Delete one object?",
			objectCount: 1,
			prefixCount: 0,
			preview: [{ key: "logs/manifest.json", type: "Object" as const }],
			remainingCount: 0,
			versioningStatus: "unversioned" as const,
		},
	};
}

export function deleteBucketDialog(bucket: BucketSummary = bucketSummary()) {
	return {
		kind: "confirm-delete-bucket" as const,
		bucket,
		source: connectionSource,
		typed: "",
	};
}

export function renameDialog(patch: Partial<RenameDialogState> = {}): RenameDialogState {
	return {
		kind: "rename",
		attemptId: 1,
		rows,
		source,
		operation: "move",
		destinationBucket: "archive",
		destinationPrefix: "logs/",
		remoteConflictPolicy: "cancel",
		singleObjectName: "manifest.json",
		typed: "",
		...patch,
	};
}
