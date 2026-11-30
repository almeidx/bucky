import { describe, expect, it } from "vitest";
import type { AppState, BrowseTabState, BucketSummary, ConnectionId, ObjectRow, TabId } from "../../../shared/types.js";
import {
	type ConnectionDialogSource,
	type DialogSource,
	areBrowseTabsSameLocation,
	bucketSelectionSourceFromTab,
	connectionDialogSourceFromTab,
	connectionSelectionSourceFromTab,
	dialogSourceFromTab,
	isActiveConnectionDialogSource,
	isActiveConnectionDialogSourceInState,
	isActiveCopyContextSource,
	isActiveDialogSource,
	isActiveDialogSourceInState,
	isConnectionSelectionTargetInState,
	isSameDialogSource,
	isTabActivationTargetInState,
} from "./dialogSources.js";
import {
	areMetadataDialogValuesEqual,
	areObjectRowsEqual,
	areStringArraysEqual,
	areStringRecordsEqual,
	isSameDeleteBucketDialog,
	isSameDeleteDialog,
	isSameDownloadDialog,
	isSameMetadataDialog,
	isSameRegionMismatchDialog,
	isSameRenameDialogAttempt,
	isSameTagsDialog,
	isSameUploadDialog,
	type DownloadDialogState,
	type MetadataDialogState,
	type MetadataDialogValues,
	type RegionMismatchDialogState,
	type RenameDialogState,
	type TagsDialogState,
	type UploadDialogState,
} from "./dialogState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const tab: BrowseTabState = {
	id: tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "logs/",
	filterText: "",
	selectedKeys: [],
	loaded: true,
};

const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "logs/",
};

const connectionSource: ConnectionDialogSource = { tabId, connectionId };

const rows: ObjectRow[] = [
	{
		id: "object:logs/manifest.json",
		type: "object",
		key: "logs/manifest.json",
		displayName: "manifest.json",
	},
];

function tabWith(patch: Partial<BrowseTabState>): BrowseTabState {
	return { ...tab, ...patch };
}

function makeState(activeTab: BrowseTabState): AppState {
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

function bucketSummary(): BucketSummary {
	return { name: "example-backups", status: "verified", manuallyPinned: false };
}

function downloadDialog(patch: Partial<DownloadDialogState> = {}): DownloadDialogState {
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

function uploadDialog(patch: Partial<UploadDialogState> = {}): UploadDialogState {
	return {
		kind: "upload",
		entries: [{ path: "/tmp/manifest.json", kind: "file" }],
		source,
		prefix: "logs/",
		conflictPolicy: "overwrite",
		...patch,
	};
}

function metadataDialog(patch: Partial<MetadataDialogState> = {}): MetadataDialogState {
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

function regionDialog(patch: Partial<RegionMismatchDialogState> = {}): RegionMismatchDialogState {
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

function deleteDialog() {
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

function deleteBucketDialog(bucket: BucketSummary) {
	return {
		kind: "confirm-delete-bucket" as const,
		bucket,
		source: connectionSource,
		typed: "",
	};
}

function renameDialog(patch: Partial<RenameDialogState> = {}): RenameDialogState {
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

const bucket = bucketSummary();
const download = downloadDialog();
const upload = uploadDialog();
const metadata = metadataDialog();
const region = regionDialog();
const tags: TagsDialogState = { kind: "tags", source, key: "logs/manifest.json", tags: "a=b", original: {} };

const dialogIdentityCases = [
	{
		name: "dialog source",
		matches: [() => isSameDialogSource(source, source)],
		differs: [() => isSameDialogSource({ ...source, prefix: "other/" }, source)],
	},
	{
		name: "download",
		matches: [() => isSameDownloadDialog(download, download)],
		differs: [() => isSameDownloadDialog(downloadDialog({ keys: ["other.json"] }), download)],
	},
	{
		name: "upload",
		matches: [() => isSameUploadDialog(upload, upload)],
		differs: [
			() => isSameUploadDialog(uploadDialog({ prefix: "other/" }), upload),
			() => isSameUploadDialog(uploadDialog({ entries: [{ path: "/tmp/manifest.json", kind: "directory" }] }), upload),
		],
	},
	{
		name: "delete",
		matches: [
			() => isSameDeleteDialog(deleteDialog(), 1),
			() => isSameDeleteDialog({ ...deleteDialog(), typed: "logs/manifest.json" }, 1),
		],
		differs: [() => isSameDeleteDialog(deleteDialog(), 2)],
	},
	{
		name: "delete bucket",
		matches: [() => isSameDeleteBucketDialog(deleteBucketDialog(bucket), bucket, connectionSource)],
		differs: [],
	},
	{
		name: "rename",
		matches: [() => isSameRenameDialogAttempt(renameDialog(), renameDialog())],
		differs: [() => isSameRenameDialogAttempt(renameDialog({ destinationBucket: "other" }), renameDialog())],
	},
	{
		name: "tags",
		matches: [() => isSameTagsDialog(tags, tags)],
		differs: [
			() => isSameTagsDialog({ ...tags, tags: "owner=ops" }, tags),
			() => isSameTagsDialog(tags, { ...tags, original: { owner: "ops" } }),
		],
	},
	{
		name: "metadata",
		matches: [() => isSameMetadataDialog(metadata, metadata)],
		differs: [
			() => isSameMetadataDialog(metadataDialog({ userMetadata: "owner=qa" }), metadata),
			() =>
				isSameMetadataDialog(
					metadataDialog({ original: { ...metadata.original, userMetadata: { owner: "qa" } } }),
					metadata,
				),
		],
	},
	{
		name: "region mismatch",
		matches: [() => isSameRegionMismatchDialog(region, region)],
		differs: [
			() => isSameRegionMismatchDialog(regionDialog({ retryPath: "s3://other/logs/" }), region),
			() => isSameRegionMismatchDialog(regionDialog({ retryTab: tabWith({ prefix: "other/" }) }), region),
		],
	},
];

describe("dialog sources", () => {
	it("builds and matches object dialog sources", () => {
		expect(dialogSourceFromTab(tab)).toEqual(source);
		expect(dialogSourceFromTab(tabWith({ bucket: undefined }))).toBeUndefined();
		expect(dialogSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
		expect(isActiveDialogSource(tab, source)).toBe(true);
		expect(isActiveDialogSource(undefined, source)).toBe(false);
		expect(isActiveDialogSource(tabWith({ prefix: "other/" }), source)).toBe(false);
		expect(isActiveDialogSourceInState(makeState(tab), source)).toBe(true);
		expect(isActiveDialogSourceInState(makeState(tabWith({ bucket: "archive" })), source)).toBe(false);
	});

	it("builds and matches connection and bucket sources", () => {
		const selectionSource = connectionSelectionSourceFromTab(tab);
		const bucketSource = bucketSelectionSourceFromTab(tab);

		expect(connectionDialogSourceFromTab(tab)).toEqual(connectionSource);
		expect(connectionDialogSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
		expect(selectionSource).toEqual(source);
		expect(connectionSelectionSourceFromTab(undefined)).toBeUndefined();
		expect(connectionSelectionSourceFromTab(tabWith({ connectionId: undefined }))).toEqual({
			tabId: tab.id,
			connectionId: undefined,
			bucket: source.bucket,
			prefix: source.prefix,
		});
		expect(bucketSource).toEqual(source);
		expect(bucketSelectionSourceFromTab(tabWith({ connectionId: undefined }))).toBeUndefined();
		expect(isActiveConnectionDialogSource(tab, connectionSource)).toBe(true);
		expect(isActiveConnectionDialogSource(undefined, connectionSource)).toBe(false);
		expect(isActiveConnectionDialogSourceInState(makeState(tab), connectionSource)).toBe(true);
		expect(isActiveDialogSource(tab, selectionSource!)).toBe(true);
		expect(isActiveDialogSource(tab, bucketSource!)).toBe(true);
		expect(isActiveCopyContextSource(tab, source)).toBe(true);
		expect(isActiveCopyContextSource(tabWith({ bucket: "archive" }), source)).toBe(false);
		expect(isActiveCopyContextSource(tab, connectionSource)).toBe(true);
		expect(isActiveCopyContextSource(tabWith({ connectionId: undefined }), connectionSource)).toBe(false);
	});

	it("matches state-level connection selection and tab activation targets", () => {
		const selectionSource = connectionSelectionSourceFromTab(tab)!;
		const connectionShell = tabWith({ bucket: undefined, prefix: "" });
		const otherConnectionId = "connection-2" as ConnectionId;

		expect(isConnectionSelectionTargetInState(makeState(connectionShell), selectionSource, connectionId)).toBe(true);
		expect(
			isConnectionSelectionTargetInState(
				{ ...makeState(connectionShell), activeTabId: undefined },
				selectionSource,
				connectionId,
			),
		).toBe(false);
		expect(
			isConnectionSelectionTargetInState(
				makeState(tabWith({ id: "tab-2" as typeof tab.id, bucket: undefined, prefix: "" })),
				selectionSource,
				connectionId,
			),
		).toBe(false);
		expect(isConnectionSelectionTargetInState(makeState(connectionShell), selectionSource, otherConnectionId)).toBe(
			false,
		);
		expect(isConnectionSelectionTargetInState(makeState(tab), selectionSource, connectionId)).toBe(false);
		expect(
			isConnectionSelectionTargetInState(
				makeState(tabWith({ bucket: undefined, prefix: "reports/" })),
				selectionSource,
				connectionId,
			),
		).toBe(false);
		expect(isTabActivationTargetInState(makeState(tab), tab)).toBe(true);
		expect(isTabActivationTargetInState(makeState(tabWith({ prefix: "other/" })), tab)).toBe(false);
	});
});

describe("dialog identity", () => {
	it.each(dialogIdentityCases)("matches $name dialog identity by source and changed fields", ({ differs, matches }) => {
		expect(matches.map((check) => check())).toEqual(matches.map(() => true));
		expect(differs.map((check) => check())).toEqual(differs.map(() => false));
	});
});

describe("dialog value comparisons", () => {
	it("compares order-sensitive string arrays", () => {
		expect(areStringArraysEqual(["a", "b"], ["a", "b"])).toBe(true);
		expect(areStringArraysEqual(["a", "b"], ["b", "a"])).toBe(false);
		expect(areStringArraysEqual(["a"], ["a", "b"])).toBe(false);
	});

	it("compares unordered string records", () => {
		expect(areStringRecordsEqual({ a: "1", b: "2" }, { b: "2", a: "1" })).toBe(true);
		expect(areStringRecordsEqual({ a: "1" }, { a: "1", b: "2" })).toBe(false);
		expect(areStringRecordsEqual({ a: "1" }, { a: "2" })).toBe(false);
	});

	it("compares browse-tab locations without view-state noise", () => {
		expect(areBrowseTabsSameLocation(tab, { ...tab, filterText: "filtered" })).toBe(true);
		expect(areBrowseTabsSameLocation(tab, { ...tab, prefix: "other/" })).toBe(false);
		expect(areBrowseTabsSameLocation(undefined, tab)).toBe(false);
	});

	it("compares object-row identity fields only", () => {
		expect(areObjectRowsEqual(rows, [{ ...rows[0]!, displayName: "Manifest" }])).toBe(true);
		expect(areObjectRowsEqual(rows, [{ ...rows[0]!, key: "other" }])).toBe(false);
	});

	it("compares persisted metadata dialog values", () => {
		const metadataValues: MetadataDialogValues = {
			contentType: "application/json",
			contentDisposition: "",
			contentEncoding: "",
			cacheControl: "",
			userMetadata: { owner: "ops" },
		};

		expect(areMetadataDialogValuesEqual(metadataValues, { ...metadataValues })).toBe(true);
		expect(
			areMetadataDialogValuesEqual(metadataValues, {
				...metadataValues,
				userMetadata: { owner: "dev" },
			}),
		).toBe(false);
	});
});
