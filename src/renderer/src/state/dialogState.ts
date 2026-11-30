import type { deleteConfirmationPlan, estimateLoadAll } from "../../../shared/modelPlans.js";
import type {
	BrowseTabState,
	BucketSummary,
	ConflictPolicy,
	ConnectionId,
	ConnectionMetadata,
	CreateObjectKind,
	DeleteVersioningStatus,
	DownloadPathLayout,
	DownloadRequest,
	ImportCandidate,
	LocalUploadEntry,
	ObjectRow,
	PresignResult,
	RemoteConflictPolicy,
	RemoteCopyMode,
	SortColumn,
	SortDirection,
	UploadRequest,
	ValidationResult,
} from "../../../shared/types.js";
import {
	areBrowseTabsSameLocation,
	type ConnectionDialogSource,
	type ConnectionSelectionSource,
	type DialogSource,
	isSameDialogSource,
} from "./dialogSources.js";

// The state of every dialog kind, and what makes two states the same dialog.
// A kind's identity lists the fields a submission was read from, so it stays
// beside the type: a field added to one usually belongs in the other.

interface DialogFeedbackState {
	error?: string;
}

export type ConnectionDialogState = DialogFeedbackState & {
	announceValidation?: boolean;
	kind: "connection";
	connection?: ConnectionMetadata;
	testing?: boolean;
	validation?: ValidationResult;
	validationRefreshError?: string;
	importCandidates?: ImportCandidate[];
	importError?: ConnectionImportError;
	importHttpWarningCandidate?: ImportCandidate;
	importPlaintextCandidate?: ImportCandidate;
	importMode?: boolean;
	importReturnToManual?: boolean;
	importLoading?: boolean;
	importingCandidateId?: string;
	plaintextConsentRequired?: boolean;
};

export type RemoveConnectionDialogState = DialogFeedbackState & {
	kind: "confirm-remove-connection";
	connection: ConnectionMetadata;
	source?: ConnectionSelectionSource;
};

export type DeleteBucketDialogState = DialogFeedbackState & {
	kind: "confirm-delete-bucket";
	bucket: BucketSummary;
	source: ConnectionDialogSource;
	typed: string;
};

export type ManualBucketDialogOrigin = "command-palette" | "sidebar";

export type ManualBucketDialogState = DialogFeedbackState & {
	kind: "manual-bucket";
	bucket: string;
	origin: ManualBucketDialogOrigin;
	source: ConnectionDialogSource;
};

export type RegionMismatchDialogState = DialogFeedbackState & {
	kind: "region-mismatch";
	connectionId: ConnectionId;
	bucket: string;
	currentRegion?: string;
	correctRegion: string;
	feedbackTarget?: "field" | "page";
	retryTab?: BrowseTabState;
	retryPath?: string;
};

export type CreateObjectDialogState = DialogFeedbackState & {
	kind: "create-object";
	objectKind: CreateObjectKind;
	name: string;
	source: DialogSource;
};

export type ConfirmDeleteDialogState = DialogFeedbackState & {
	kind: "confirm-delete";
	attemptId: number;
	keys: string[];
	prefixes: string[];
	rows: ObjectRow[];
	source: DialogSource;
	plan: ReturnType<typeof deleteConfirmationPlan>;
	typed: string;
	versioningStatus: DeleteVersioningStatus;
};

export type RenameDialogState = DialogFeedbackState & {
	kind: "rename";
	attemptId: number;
	rows: ObjectRow[];
	source: DialogSource;
	operation: RemoteCopyMode;
	destinationBucket: string;
	destinationPrefix: string;
	remoteConflictPolicy: RemoteConflictPolicy;
	singleObjectName?: string;
	typed: string;
	typedTarget?: "bucket" | "prefix";
	typedValue?: string;
	requestRevision?: string;
};

export type TagsDialogState = DialogFeedbackState & {
	kind: "tags";
	source: DialogSource;
	key: string;
	tags: string;
	original: Record<string, string>;
};

/** `scan` failed while discovering profiles; `import` failed while importing the selected one. */
export interface ConnectionImportError {
	kind: "import" | "scan";
	message: string;
}

export interface MetadataDialogValues {
	contentType?: string;
	contentDisposition?: string;
	contentEncoding?: string;
	cacheControl?: string;
	userMetadata: Record<string, string>;
}

export type MetadataDialogState = DialogFeedbackState & {
	kind: "metadata";
	source: DialogSource;
	key: string;
	contentType: string;
	contentDisposition: string;
	contentEncoding: string;
	cacheControl: string;
	userMetadata: string;
	storageClass?: string;
	original: MetadataDialogValues;
};

export type PresignDialogState = DialogFeedbackState & {
	kind: "presign";
	source: DialogSource;
	key: string;
	expires: number;
	filename: string;
	requestRevision?: number;
	result?: PresignResult;
};

export type DownloadDialogState = DialogFeedbackState & {
	kind: "download";
	keys: string[];
	prefixes: string[];
	source: DialogSource;
	destination: string;
	destinationKind: NonNullable<DownloadRequest["destinationKind"]>;
	pathLayout: DownloadPathLayout;
	conflictPolicy: Exclude<ConflictPolicy, "ask" | "cancel">;
	rememberDefault: boolean;
	alwaysAsk: boolean;
};

export type UploadDialogState = DialogFeedbackState & {
	kind: "upload";
	entries: LocalUploadEntry[];
	source: DialogSource;
	prefix: string;
	conflictPolicy: UploadRequest["conflictPolicy"];
};

export type LoadAllDialogState = DialogFeedbackState & {
	kind: "load-all";
	source: DialogSource;
	reason: "filter" | "manual" | "sort";
	estimate: ReturnType<typeof estimateLoadAll>;
	filterText: string;
	loadedCount: number;
	sort?: { column: SortColumn; direction: SortDirection };
};

export type RowCeilingDialogState = DialogFeedbackState & {
	kind: "row-ceiling";
	loadedCount: number;
	ceiling: number;
	nextCeiling: number;
};

export type OpenDialogState =
	| ConnectionDialogState
	| RemoveConnectionDialogState
	| DeleteBucketDialogState
	| ManualBucketDialogState
	| RegionMismatchDialogState
	| CreateObjectDialogState
	| ConfirmDeleteDialogState
	| RenameDialogState
	| TagsDialogState
	| MetadataDialogState
	| PresignDialogState
	| DownloadDialogState
	| UploadDialogState
	| LoadAllDialogState
	| RowCeilingDialogState;

export type DialogState = { kind: "none" } | OpenDialogState;

export function isSameDeleteBucketDialog(
	dialog: DialogState,
	bucket: BucketSummary,
	source: ConnectionDialogSource,
): boolean {
	return (
		dialog.kind === "confirm-delete-bucket" &&
		dialog.bucket.name === bucket.name &&
		dialog.source.tabId === source.tabId &&
		dialog.source.connectionId === source.connectionId
	);
}

export function isSameRegionMismatchDialog(dialog: DialogState, expected: RegionMismatchDialogState): boolean {
	return (
		dialog.kind === "region-mismatch" &&
		dialog.connectionId === expected.connectionId &&
		dialog.bucket === expected.bucket &&
		dialog.currentRegion === expected.currentRegion &&
		dialog.correctRegion === expected.correctRegion &&
		dialog.feedbackTarget === expected.feedbackTarget &&
		dialog.retryPath === expected.retryPath &&
		areBrowseTabsSameLocation(dialog.retryTab, expected.retryTab)
	);
}

export function isSameDownloadDialog(dialog: DialogState, expected: DownloadDialogState): boolean {
	return (
		dialog.kind === "download" &&
		isSameDialogSource(dialog.source, expected.source) &&
		areStringArraysEqual(dialog.keys, expected.keys) &&
		areStringArraysEqual(dialog.prefixes, expected.prefixes) &&
		dialog.destination === expected.destination &&
		dialog.destinationKind === expected.destinationKind &&
		dialog.pathLayout === expected.pathLayout &&
		dialog.conflictPolicy === expected.conflictPolicy &&
		dialog.rememberDefault === expected.rememberDefault &&
		dialog.alwaysAsk === expected.alwaysAsk
	);
}

export function isSameUploadDialog(dialog: DialogState, expected: UploadDialogState): boolean {
	return (
		dialog.kind === "upload" &&
		isSameDialogSource(dialog.source, expected.source) &&
		dialog.entries.length === expected.entries.length &&
		dialog.entries.every(
			(entry, index) => entry.path === expected.entries[index]?.path && entry.kind === expected.entries[index]?.kind,
		) &&
		dialog.prefix === expected.prefix &&
		dialog.conflictPolicy === expected.conflictPolicy
	);
}

export function isSameDeleteDialog(dialog: DialogState, attemptId: number): boolean {
	return dialog.kind === "confirm-delete" && dialog.attemptId === attemptId;
}

export function isSameRenameDialogAttempt(
	dialog: DialogState,
	expected: RenameDialogState,
): dialog is RenameDialogState {
	return (
		dialog.kind === "rename" &&
		dialog.attemptId === expected.attemptId &&
		isSameDialogSource(dialog.source, expected.source) &&
		areObjectRowsEqual(dialog.rows, expected.rows) &&
		dialog.destinationBucket === expected.destinationBucket &&
		dialog.destinationPrefix === expected.destinationPrefix &&
		dialog.operation === expected.operation &&
		dialog.remoteConflictPolicy === expected.remoteConflictPolicy &&
		dialog.singleObjectName === expected.singleObjectName &&
		dialog.typed === expected.typed &&
		dialog.typedTarget === expected.typedTarget &&
		dialog.typedValue === expected.typedValue &&
		dialog.requestRevision === expected.requestRevision
	);
}

export function isSameTagsDialog(dialog: DialogState, expected: TagsDialogState): boolean {
	return (
		dialog.kind === "tags" &&
		isSameDialogSource(dialog.source, expected.source) &&
		dialog.key === expected.key &&
		dialog.tags === expected.tags &&
		areStringRecordsEqual(dialog.original, expected.original)
	);
}

export function isSameMetadataDialog(dialog: DialogState, expected: MetadataDialogState): boolean {
	return (
		dialog.kind === "metadata" &&
		isSameDialogSource(dialog.source, expected.source) &&
		dialog.key === expected.key &&
		dialog.contentType === expected.contentType &&
		dialog.contentDisposition === expected.contentDisposition &&
		dialog.contentEncoding === expected.contentEncoding &&
		dialog.cacheControl === expected.cacheControl &&
		dialog.userMetadata === expected.userMetadata &&
		dialog.storageClass === expected.storageClass &&
		areMetadataDialogValuesEqual(dialog.original, expected.original)
	);
}

export function areMetadataDialogValuesEqual(left: MetadataDialogValues, right: MetadataDialogValues): boolean {
	return (
		left.contentType === right.contentType &&
		left.contentDisposition === right.contentDisposition &&
		left.contentEncoding === right.contentEncoding &&
		left.cacheControl === right.cacheControl &&
		areStringRecordsEqual(left.userMetadata, right.userMetadata)
	);
}

export function areStringArraysEqual(left: string[], right: string[]): boolean {
	return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function areStringRecordsEqual(left: Record<string, string>, right: Record<string, string>): boolean {
	const leftEntries = Object.entries(left);
	return leftEntries.length === Object.keys(right).length && leftEntries.every(([key, value]) => right[key] === value);
}

/** Rows are the same selection when their identity fields match; sizes and dates may have been refreshed. */
export function areObjectRowsEqual(left: ObjectRow[], right: ObjectRow[]): boolean {
	return (
		left.length === right.length &&
		left.every((row, index) => {
			const other = right[index]!;
			return row.id === other.id && row.type === other.type && row.key === other.key;
		})
	);
}
