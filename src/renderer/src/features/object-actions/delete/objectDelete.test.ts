/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	HeadObjectDetails,
	ObjectRow,
	TabId,
} from "../../../../../shared/types.js";
import { resetAppSession } from "../../../state/appSession.js";
import { contextMenuStore, showBucketContextMenu } from "../../../state/contextMenuStore.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ConfirmDeleteDialogState, DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import {
	getInspectorDetails,
	objectDetailsStore,
	setInspector,
	setPreview,
} from "../../../state/objectDetailsStore.js";
import {
	getFocusedRowId,
	getSelectionAnchorRowId,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "../../../state/objectListFocusStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import {
	getRendererActiveTab,
	getRendererSnapshot,
	setRendererSnapshot,
} from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeOperationReport, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { confirmDelete, requestDelete } from "./objectDelete.js";

type BucketVersioning = BuckyApi["bucketVersioning"];
type StartDelete = BuckyApi["startDelete"];
type UpdateTab = BuckyApi["updateTab"];

const DELETE_LOCATION_CHANGED_STATUS = "Delete location changed. Reopen the delete request from the current location.";

const versioningWarning =
	"This bucket appears versioned. Delete creates a delete marker and does not purge previous versions.";

const source: DialogSource = { tabId, connectionId, bucket: "example-backups", prefix: "docs/" };

const objectRow: ObjectRow = {
	id: "object:docs/report.txt",
	type: "object",
	key: "docs/report.txt",
	displayName: "report.txt",
	size: 1024,
};

const prefixRow: ObjectRow = {
	id: "prefix:docs/photos/",
	type: "prefix",
	key: "docs/photos/",
	displayName: "photos",
};

const folderMarkerRow: ObjectRow = {
	id: "folder-marker:docs/empty-folder/",
	type: "folder-marker",
	key: "docs/empty-folder/",
	displayName: "empty-folder/",
};

const deletedRow: ObjectRow = {
	id: "object:api/schema.json",
	type: "object",
	key: "api/schema.json",
	displayName: "schema.json",
	size: 128,
};

const keptRow: ObjectRow = {
	id: "object:api/readme.md",
	type: "object",
	key: "api/readme.md",
	displayName: "readme.md",
	size: 256,
};

const deletedPrefixRow: ObjectRow = {
	id: "prefix:logs/",
	type: "prefix",
	key: "logs/",
	displayName: "logs/",
};

const deletedPrefixChildRow: ObjectRow = {
	id: "object:logs/2026-06-21.json",
	type: "object",
	key: "logs/2026-06-21.json",
	displayName: "2026-06-21.json",
	size: 512,
};

/** Opens the delete confirmation for `rows` the way the app does, with `typed` in its confirmation field. */
async function openDelete(
	rows: ObjectRow[],
	typed = "",
	dialogSource: DialogSource = source,
): Promise<ConfirmDeleteDialogState> {
	await requestDelete(rows, dialogSource);
	setDialog((current) => (current.kind === "confirm-delete" ? { ...current, typed } : current));
	const dialog = getDialogState();
	if (dialog.kind !== "confirm-delete") {
		throw new Error("The delete confirmation did not open.");
	}
	return dialog;
}

function rejectingStartDelete(beforeFailure?: () => void) {
	return vi.fn<StartDelete>(async () => {
		beforeFailure?.();
		throw new Error("Queue unavailable.");
	});
}

function leaveDeleteLocation(): void {
	showTab({ connectionId: "other-connection" as ConnectionId });
}

describe("requestDelete", () => {
	it("ignores delete requests without a source or rows", async () => {
		const noSource = seed({ tab: { bucket: undefined } });

		await requestDelete();

		expect(noSource.bucketVersioning).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });

		const noRows = seed({ selectedRows: [] });

		await requestDelete();

		expect(noRows.bucketVersioning).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("opens immediately, then applies the matching versioning result", async () => {
		const versioning = Promise.withResolvers<string | undefined>();
		const api = seed({ api: { bucketVersioning: vi.fn<BucketVersioning>(() => versioning.promise) } });

		const request = requestDelete();

		expect(getDialogState()).toMatchObject({
			kind: "confirm-delete",
			keys: [objectRow.key],
			prefixes: [prefixRow.key],
			source,
			versioningStatus: "checking",
		});
		expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");

		versioning.resolve("Enabled");
		await request;

		expect(getDialogState()).toMatchObject({
			kind: "confirm-delete",
			plan: { versioningWarning },
			versioningStatus: "versioned",
		});
	});

	it("keeps failed versioning checks explicit instead of assuming unversioned", async () => {
		seed({
			api: {
				bucketVersioning: vi.fn<BucketVersioning>(async () => {
					throw new Error("Versioning denied.");
				}),
			},
		});

		await requestDelete();

		expect(getDialogState()).toMatchObject({
			kind: "confirm-delete",
			plan: { versioningWarning: expect.stringContaining("could not be checked") },
			versioningStatus: "unknown",
		});
	});

	it("ignores out-of-order versioning results from older attempts", async () => {
		const first = Promise.withResolvers<string | undefined>();
		const second = Promise.withResolvers<string | undefined>();
		seed({
			api: {
				bucketVersioning: vi
					.fn<BucketVersioning>()
					.mockImplementationOnce(() => first.promise)
					.mockImplementationOnce(() => second.promise),
			},
		});

		const firstRequest = requestDelete([objectRow], source);
		const firstAttempt = openDeleteAttemptId();
		const secondRequest = requestDelete([prefixRow], source);
		const secondAttempt = openDeleteAttemptId();
		expect(secondAttempt).toBeGreaterThan(firstAttempt);

		second.resolve(undefined);
		await secondRequest;
		expect(getDialogState()).toMatchObject({
			attemptId: secondAttempt,
			prefixes: [prefixRow.key],
			versioningStatus: "unversioned",
		});

		first.resolve("Enabled");
		await firstRequest;
		expect(getDialogState()).toMatchObject({
			attemptId: secondAttempt,
			plan: { versioningWarning: undefined },
			versioningStatus: "unversioned",
		});
	});

	it("keeps the captured rows when selection changes during versioning lookup", async () => {
		const versioning = Promise.withResolvers<string | undefined>();
		seed({
			api: { bucketVersioning: vi.fn<BucketVersioning>(() => versioning.promise) },
			selectedRows: [objectRow],
		});

		const request = requestDelete();
		showTab({ selectedKeys: [prefixRow.key], selectedRowIds: [prefixRow.id] });
		versioning.resolve(undefined);
		await request;

		expect(getDialogState()).toMatchObject({
			keys: [objectRow.key],
			prefixes: [],
			rows: [objectRow],
		});
	});

	it("uses explicit rows and source when requesting delete from a context menu", async () => {
		const contextSource = { ...source, bucket: "archive-bucket", prefix: "archive/" };
		const api = seed({ tab: { bucket: contextSource.bucket, prefix: contextSource.prefix } });

		await requestDelete([objectRow], contextSource);

		expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "archive-bucket");
		expect(getDialogState()).toMatchObject({
			kind: "confirm-delete",
			keys: [objectRow.key],
			prefixes: [],
			source: contextSource,
		});
	});

	it("closes the matching attempt when its captured location changes", async () => {
		const api = seed({
			api: {
				bucketVersioning: vi.fn<BucketVersioning>(async () => {
					showTab({ bucket: "other-bucket" });
					return undefined;
				}),
			},
		});

		await requestDelete();

		expect(api.bucketVersioning).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(DELETE_LOCATION_CHANGED_STATUS);
	});

	it("leaves a newer dialog and the status alone when a replaced attempt's location changes", async () => {
		const versioning = Promise.withResolvers<string | undefined>();
		seed({ api: { bucketVersioning: vi.fn<BucketVersioning>(() => versioning.promise) } });
		const newerDialog: DialogState = { kind: "create-object", objectKind: "folder", name: "", source };

		const request = requestDelete();
		setDialog(newerDialog);
		showTab({ bucket: "other-bucket" });
		versioning.resolve(undefined);
		await request;

		expect(getDialogState()).toBe(newerDialog);
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("preserves ordered row types in a bounded confirmation preview", async () => {
		seed();
		const rows = [
			objectRow,
			prefixRow,
			folderMarkerRow,
			{ ...objectRow, id: "object:docs/2", key: "docs/2" },
			{ ...objectRow, id: "object:docs/3", key: "docs/3" },
			{ ...objectRow, id: "object:docs/4", key: "docs/4" },
		] satisfies ObjectRow[];

		await requestDelete(rows, source);

		expect(getDialogState()).toMatchObject({
			plan: {
				objectCount: 5,
				prefixCount: 1,
				remainingCount: 1,
				preview: [
					{ key: objectRow.key, type: "Object" },
					{ key: prefixRow.key, type: "Prefix" },
					{ key: folderMarkerRow.key, type: "Folder marker" },
					{ key: "docs/2", type: "Object" },
					{ key: "docs/3", type: "Object" },
				],
			},
		});
	});
});

describe("requestDelete across app sessions", () => {
	it("keeps a versioning lookup from an ended session out of the next session's confirmation", async () => {
		const stale = Promise.withResolvers<string | undefined>();
		seed({ api: { bucketVersioning: vi.fn<BucketVersioning>(() => stale.promise) } });
		const fromEndedSession = requestDelete();

		resetAppSession();
		const current = Promise.withResolvers<string | undefined>();
		seed({ api: { bucketVersioning: vi.fn<BucketVersioning>(() => current.promise) } });
		const fromCurrentSession = requestDelete();

		stale.resolve("Enabled");
		await fromEndedSession;
		expect(getDialogState()).toMatchObject({ kind: "confirm-delete", versioningStatus: "checking" });

		current.resolve(undefined);
		await fromCurrentSession;
		expect(getDialogState()).toMatchObject({ kind: "confirm-delete", versioningStatus: "unversioned" });
	});
});

describe("confirmDelete", () => {
	it("ignores non-confirm-delete dialogs", async () => {
		const api = seed();
		const dialog = getDialogState();
		const page = getObjectPage();

		await confirmDelete();

		expect(api.startDelete).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(page);
	});

	it("starts delete, removes the deleted rows, and closes the matching dialog", async () => {
		const api = seed();
		await openDelete([objectRow, prefixRow], prefixRow.key);

		await confirmDelete();

		expect(api.startDelete).toHaveBeenCalledOnce();
		expect(api.startDelete).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			keys: [objectRow.key],
			prefixes: [prefixRow.key],
		});
		expect(getObjectPage().rows).toEqual([]);
		expect(getObjectPage().status).toBe("Delete queued; removed 2 loaded rows.");
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("does not start delete for stale confirmation dialogs", async () => {
		const api = seed();
		await openDelete([objectRow]);
		leaveDeleteLocation();

		await confirmDelete();

		expect(api.startDelete).not.toHaveBeenCalled();
		expect(getObjectPage().rows).toEqual([objectRow, prefixRow]);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(DELETE_LOCATION_CHANGED_STATUS);
	});

	it("preserves a typed confirmation until it is submittable", async () => {
		const api = seed();
		const dialog = await openDelete([prefixRow], "docs/photo");

		await confirmDelete();

		expect(api.startDelete).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
	});

	it("starts a typed confirmation once the bucket name of a multi-prefix delete is typed", async () => {
		const api = seed();
		await openDelete([prefixRow, { ...prefixRow, id: "prefix:docs/configs/", key: "docs/configs/" }], source.bucket);

		await confirmDelete();

		expect(api.startDelete).toHaveBeenCalledOnce();
	});

	it("leaves a dialog dismissed while the delete was starting closed", async () => {
		seed({
			api: {
				startDelete: vi.fn<StartDelete>(async () => {
					setDialog({ kind: "none" });
					return makeOperationReport("operation-1", "delete");
				}),
			},
		});
		await openDelete([objectRow]);

		await confirmDelete();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().rows).toEqual([prefixRow]);
	});

	it("records active delete start failures", async () => {
		seed({ api: { startDelete: rejectingStartDelete() } });
		const dialog = await openDelete([objectRow]);

		await confirmDelete();

		expect(getDialogState()).toEqual({
			...dialog,
			error: "Delete start failed: Queue unavailable.",
		});
		expect(getObjectPage().status).toBe("Ready.");
		expect(getObjectPage().rows).toEqual([objectRow, prefixRow]);
	});

	it("clears the previous start failure while the next attempt is pending", async () => {
		const pending = Promise.withResolvers<Awaited<ReturnType<StartDelete>>>();
		seed({ api: { startDelete: vi.fn<StartDelete>(() => pending.promise) } });
		const dialog = await openDelete([objectRow]);
		setDialog({ ...dialog, error: "Delete start failed: Queue unavailable." });

		const confirmation = confirmDelete();

		expect(getDialogState()).toMatchObject({ kind: "confirm-delete", error: undefined });
		pending.resolve(makeOperationReport("operation-1", "delete"));
		await confirmation;
	});

	it("closes stale dialogs instead of surfacing failures after start requests reject", async () => {
		seed({ api: { startDelete: rejectingStartDelete(leaveDeleteLocation) } });
		await openDelete([objectRow]);

		await confirmDelete();

		expect(getObjectPage().rows).toEqual([objectRow, prefixRow]);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(DELETE_LOCATION_CHANGED_STATUS);
	});

	it("leaves the listing and its overlays alone when the source changes after delete starts", async () => {
		const api = seed({
			api: {
				startDelete: vi.fn<StartDelete>(async () => {
					leaveDeleteLocation();
					return makeOperationReport("operation-1", "delete");
				}),
			},
		});
		await openDelete([objectRow]);
		const inspector = headDetails(objectRow.key);
		setInspector(inspector);
		openBucketContextMenu();

		await confirmDelete();

		expect(api.startDelete).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			keys: [objectRow.key],
			prefixes: [],
		});
		expect(getObjectPage().rows).toEqual([objectRow, prefixRow]);
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(contextMenuStore.state.bucketContextMenu).toBeDefined();
		expect(getInspectorDetails()).toBe(inspector);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("preserves newer delete dialogs when closing the completed request", async () => {
		let newerDialog: DialogState | undefined;
		const api = seed({
			api: {
				startDelete: vi.fn<StartDelete>(async () => {
					setDialog(newerDialog!);
					return makeOperationReport("operation-1", "delete");
				}),
			},
		});
		newerDialog = await openDelete([prefixRow]);
		await openDelete([objectRow]);

		await confirmDelete();

		expect(api.startDelete).toHaveBeenCalledOnce();
		expect(getDialogState()).toBe(newerDialog);
	});

	it("does not attach a queue failure to a newer delete attempt", async () => {
		let newerDialog: DialogState | undefined;
		seed({
			api: {
				startDelete: vi.fn<StartDelete>(async () => {
					setDialog(newerDialog!);
					throw new Error("Older queue unavailable.");
				}),
			},
		});
		newerDialog = await openDelete([prefixRow]);
		await openDelete([objectRow]);

		await confirmDelete();

		expect(getDialogState()).toBe(newerDialog);
		expect(getDialogState()).not.toHaveProperty("error");
	});
});

describe("confirmDelete optimistic removal", () => {
	const optimisticSource: DialogSource = { ...source, prefix: "api/" };
	const loadedRows = [deletedRow, keptRow, deletedPrefixRow, deletedPrefixChildRow];

	/** Opens a confirmed delete of `deletedRows` over the loaded API listing, with related UI state showing. */
	async function seedOptimisticDelete(
		options: {
			api?: Partial<BuckyApi>;
			deletedRows?: ObjectRow[];
			selectedRows?: ObjectRow[];
		} = {},
	): Promise<BuckyApi> {
		const deletedRows = options.deletedRows ?? [deletedRow, deletedPrefixRow];
		const api = seed({
			api: options.api,
			rows: loadedRows,
			selectedRows: options.selectedRows ?? [deletedRow, keptRow, deletedPrefixChildRow],
			tab: { prefix: optimisticSource.prefix },
		});
		await openDelete(deletedRows, deletedRows.includes(deletedPrefixRow) ? deletedPrefixRow.key : "", optimisticSource);
		setInspector(headDetails(deletedRow.key));
		setPreview({ kind: "error", title: deletedPrefixChildRow.key, bytesFetched: 0 });
		setFocusedRowId(deletedRow.id);
		setSelectionAnchorRowId(deletedRow.id);
		openBucketContextMenu();
		return api;
	}

	it("removes loaded rows and clears related UI state", async () => {
		await seedOptimisticDelete();

		await confirmDelete();

		expect(getObjectPage().rows).toEqual([keptRow]);
		expect(getObjectPage().status).toBe("Delete queued; removed 3 loaded rows.");
		expect(getFocusedRowId()).toBeUndefined();
		expect(getSelectionAnchorRowId()).toBeUndefined();
		expect(contextMenuStore.state).toEqual({});
		expect(getInspectorDetails()).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();
	});

	it("clears inspector details of an object under a deleted prefix", async () => {
		await seedOptimisticDelete();
		setInspector(headDetails(deletedPrefixChildRow.key));

		await confirmDelete();

		expect(getInspectorDetails()).toBeUndefined();
	});

	it("keeps focus and inspector details on a row the delete did not remove", async () => {
		await seedOptimisticDelete();
		setFocusedRowId(keptRow.id);
		const inspector = headDetails(keptRow.key);
		setInspector(inspector);

		await confirmDelete();

		expect(getFocusedRowId()).toBe(keptRow.id);
		expect(getInspectorDetails()).toBe(inspector);
	});

	it("persists selection cleanup after local optimistic deletion", async () => {
		const persisted = Promise.withResolvers<AppState>();
		const api = await seedOptimisticDelete({ api: { updateTab: vi.fn<UpdateTab>(() => persisted.promise) } });
		const otherTab = { ...getRendererActiveTab()!, id: "tab-2" as TabId, selectedKeys: [deletedRow.key] };
		setRendererSnapshot((snapshot) =>
			snapshot ? { ...snapshot, state: { ...snapshot.state, tabs: [...snapshot.state.tabs, otherTab] } } : snapshot,
		);

		const confirmation = confirmDelete();
		await vi.waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				selectedKeys: [keptRow.key],
				selectedRowIds: [keptRow.id],
			}),
		);
		expect(getRendererActiveTab()).toMatchObject({
			selectedKeys: [keptRow.key],
			selectedRowIds: [keptRow.id],
		});
		expect(getRendererSnapshot()?.state.tabs[1]).toBe(otherTab);

		const persistedState = makeState({
			prefix: optimisticSource.prefix,
			loaded: true,
			selectedKeys: [keptRow.key],
			selectedRowIds: [keptRow.id],
			filterText: "persisted",
		});
		persisted.resolve(persistedState);
		await confirmation;

		expect(getRendererActiveTab()).toBe(persistedState.tabs[0]);
	});

	it("skips selection persistence when selected rows are unchanged", async () => {
		const api = await seedOptimisticDelete({ deletedRows: [deletedRow], selectedRows: [keptRow] });
		const tab = getRendererActiveTab();

		await confirmDelete();

		expect(getObjectPage().rows).toEqual([keptRow, deletedPrefixRow, deletedPrefixChildRow]);
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getRendererActiveTab()).toBe(tab);
		expect(contextMenuStore.state).toEqual({});
	});

	it("does not apply stale persisted selection state after updateTab returns", async () => {
		const staleState = makeState({
			prefix: "other/",
			selectedKeys: [keptRow.key],
			selectedRowIds: [keptRow.id],
		});
		await seedOptimisticDelete({ api: { updateTab: vi.fn<UpdateTab>(async () => staleState) } });

		await confirmDelete();

		expect(getRendererActiveTab()).toMatchObject({
			prefix: optimisticSource.prefix,
			selectedKeys: [keptRow.key],
			selectedRowIds: [keptRow.id],
		});
	});

	it("records selection cleanup failures on the optimistic object page", async () => {
		await seedOptimisticDelete({
			api: {
				updateTab: vi.fn<UpdateTab>(async () => {
					throw new Error("State store offline.");
				}),
			},
		});

		await confirmDelete();

		expect(getObjectPage().status).toBe("Delete queued, but selection cleanup failed: State store offline.");
		expect(getInspectorDetails()).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

/** Shows the listing the delete fixtures are opened from, with `selectedRows` selected in it and no dialog open. */
function seed(
	options: {
		api?: Partial<BuckyApi>;
		rows?: ObjectRow[];
		selectedRows?: ObjectRow[];
		tab?: Partial<BrowseTabState>;
	} = {},
): BuckyApi {
	const selectedRows = options.selectedRows ?? [objectRow, prefixRow];
	const snapshot = makeSnapshot(
		makeState({
			prefix: source.prefix,
			loaded: true,
			selectedKeys: selectedRows.map((row) => row.key),
			selectedRowIds: selectedRows.map((row) => row.id),
			...options.tab,
		}),
	);
	setRendererSnapshot(snapshot);
	setObjectPage(objectPage(options.rows ?? [objectRow, prefixRow]));
	setDialog({ kind: "none" });
	return installMockApi(snapshot, options.api);
}

function showTab(overrides: Partial<BrowseTabState>): void {
	setRendererSnapshot(makeSnapshot(makeState({ prefix: source.prefix, loaded: true, ...overrides })));
}

function openDeleteAttemptId(): number {
	const dialog = getDialogState();
	return dialog.kind === "confirm-delete" ? dialog.attemptId : -1;
}

function openBucketContextMenu(): void {
	showBucketContextMenu({
		x: 1,
		y: 1,
		bucket: { name: source.bucket, status: "verified", manuallyPinned: false },
		source,
	});
}

function objectPage(rows: ObjectRow[]): ObjectPageState {
	return {
		rows,
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	};
}

function headDetails(key: string): HeadObjectDetails {
	return {
		bucket: source.bucket,
		key,
		escapedKey: key,
		s3Uri: `s3://${source.bucket}/${key}`,
		contentType: "application/json",
		etag: "etag",
		metadata: {},
		tags: {},
	};
}
