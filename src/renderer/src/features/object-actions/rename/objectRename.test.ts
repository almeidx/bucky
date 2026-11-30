/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState, ConnectionId, ObjectRow, OperationReport, TabId } from "../../../../../shared/types.js";
import { resetAppSession } from "../../../state/appSession.js";
import { contextMenuStore } from "../../../state/contextMenuStore.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { DialogState, RenameDialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { getObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeOperationReport, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { buildObjectRenameDialogState, confirmRename, openRenameDialog } from "./objectRename.js";

type StartRename = BuckyApi["startRename"];

const RENAME_QUEUED_STATUS = "Rename queued. Refresh after it finishes to update this list.";
const RENAME_SELECTION_CHANGED_STATUS = "Rename selection changed. Select the items again to rename or move.";

const source: DialogSource = { tabId, connectionId, bucket: "example-backups", prefix: "docs/" };

const objectRow: ObjectRow = {
	id: "object:docs/report.txt",
	type: "object",
	key: "docs/report.txt",
	displayName: "report.txt",
	size: 1024,
};

const siblingRow: ObjectRow = {
	id: "object:docs/notes.txt",
	type: "object",
	key: "docs/notes.txt",
	displayName: "notes.txt",
	size: 256,
};

const prefixRow: ObjectRow = {
	id: "prefix:docs/photos/",
	type: "prefix",
	key: "docs/photos/",
	displayName: "photos",
};

const videosPrefixRow: ObjectRow = {
	...prefixRow,
	id: "prefix:docs/videos/",
	key: "docs/videos/",
	displayName: "videos",
};

function rejectingStartRename(beforeFailure?: () => void) {
	return vi.fn<StartRename>(async () => {
		beforeFailure?.();
		throw new Error("Queue unavailable.");
	});
}

function pendingStartRename() {
	const pending = Promise.withResolvers<OperationReport>();
	return { pending, startRename: vi.fn<StartRename>(() => pending.promise) };
}

describe("openRenameDialog", () => {
	it("opens the move dialog for the active selection", () => {
		seed({ selectedRows: [objectRow, prefixRow] });

		openRenameDialog();

		expect(getDialogState()).toMatchObject({
			kind: "rename",
			operation: "move",
			rows: [objectRow, prefixRow],
			source,
			singleObjectName: undefined,
			typedTarget: "prefix",
			typedValue: prefixRow.key,
		});
	});

	it("opens for the given rows, source, operation and mode instead of the selection", () => {
		seed({ selectedRows: [objectRow] });
		const contextSource = { ...source, prefix: "archive/" };

		openRenameDialog([siblingRow], contextSource, "copy");
		expect(getDialogState()).toMatchObject({ kind: "rename", operation: "copy", rows: [siblingRow] });
		expect(getDialogState()).toHaveProperty("source", contextSource);

		openRenameDialog([siblingRow], source, "move", "single-object");
		expect(getDialogState()).toMatchObject({ kind: "rename", operation: "move", singleObjectName: "notes.txt" });
	});

	it("opens nothing without rows or a browsable location", () => {
		seed({ selectedRows: [] });
		openRenameDialog();
		expect(getDialogState()).toEqual({ kind: "none" });

		seed({ selectedRows: [objectRow], tab: { bucket: undefined } });
		openRenameDialog();
		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

describe("confirmRename", () => {
	it("starts single-object renames, applies queued status, and closes matching dialogs", async () => {
		const api = seed({ dialog: renameDialog({ remoteConflictPolicy: "overwrite" }) });

		await confirmRename();

		expect(api.startRename).toHaveBeenCalledOnce();
		expect(api.startRename).toHaveBeenCalledWith(
			connectionId,
			expect.objectContaining({
				operation: "move",
				sourceBucket: source.bucket,
				destinationBucket: source.bucket,
				destinationPrefix: source.prefix,
				remoteConflictPolicy: "overwrite",
				items: [
					expect.objectContaining({
						sourceKey: objectRow.key,
						destinationKey: "docs/archive.txt",
						deleteOriginalAfterCopy: true,
					}),
				],
				prefixItems: [],
			}),
		);
		expect(getObjectPage().status).toBe(RENAME_QUEUED_STATUS);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("confirms the attempt it is given when that attempt is the open dialog", async () => {
		const dialog = renameDialog();
		const api = seed({ dialog });

		await confirmRename(renameDialog({ singleObjectName: "other.txt" }));
		expect(api.startRename).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);

		await confirmRename(dialog);
		expect(api.startRename).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("starts non-single renames without applying single-object queued status", async () => {
		const api = seed({
			dialog: renameDialog({
				rows: [objectRow, siblingRow],
				destinationPrefix: "archive/",
				singleObjectName: undefined,
			}),
		});
		openMenus();

		await confirmRename();

		expect(api.startRename).toHaveBeenCalledOnce();
		expect(api.startRename).toHaveBeenCalledWith(
			connectionId,
			expect.objectContaining({
				items: [
					expect.objectContaining({ sourceKey: "docs/report.txt" }),
					expect.objectContaining({ sourceKey: "docs/notes.txt" }),
				],
			}),
		);
		expect(getObjectPage().status).toBe("Ready.");
		expect(contextMenuStore.state.contextMenu).toBeDefined();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("ignores non-rename dialogs", async () => {
		const api = seed({ dialog: { kind: "none" } });
		const dialog = getDialogState();
		const page = getObjectPage();

		await confirmRename();

		expect(api.startRename).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(page);
	});

	it.each([
		{
			caseName: "closes stale rename dialogs before starting rename requests",
			leave: () => showTab({ prefix: "archive/" }),
		},
		{
			caseName: "closes stale rename dialogs when there is no active tab",
			leave: () => setRendererSnapshot(undefined),
		},
	])("$caseName", async ({ leave }) => {
		const api = seed({ dialog: renameDialog() });
		leave();

		await confirmRename();

		expect(api.startRename).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(RENAME_SELECTION_CHANGED_STATUS);
	});

	it("preserves disabled single-object rename dialogs without starting requests", async () => {
		const dialog = renameDialog({ singleObjectName: "report.txt" });
		const api = seed({ dialog });

		await confirmRename();

		expect(api.startRename).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("records active rename start failures without closing the dialog", async () => {
		const dialog = renameDialog();
		seed({ api: { startRename: rejectingStartRename() }, dialog });

		await confirmRename();

		expect(getDialogState()).toEqual({
			...dialog,
			error: "Rename start failed: Queue unavailable.",
		});
		expect(getObjectPage().status).toBe("Rename start failed: Queue unavailable.");
	});

	it("deduplicates a pending attempt and never closes a replacement dialog", async () => {
		const { pending, startRename } = pendingStartRename();
		const replacement = renameDialog();
		seed({ api: { startRename }, dialog: renameDialog() });

		const first = confirmRename();
		const duplicate = confirmRename();
		expect(startRename).toHaveBeenCalledOnce();

		setDialog(replacement);
		pending.resolve(makeOperationReport("operation-1", "rename"));
		await Promise.all([first, duplicate]);

		expect(getDialogState()).toBe(replacement);
	});

	it("accepts a new attempt once the pending one settled", async () => {
		const startRename = rejectingStartRename();
		seed({ api: { startRename }, dialog: renameDialog() });

		await confirmRename();
		await confirmRename();

		expect(startRename).toHaveBeenCalledTimes(2);
	});

	it("never writes an older attempt failure into a replacement dialog", async () => {
		const { pending, startRename } = pendingStartRename();
		const replacement = renameDialog();
		seed({ api: { startRename }, dialog: renameDialog() });

		const confirmation = confirmRename();
		setDialog(replacement);
		pending.reject(new Error("Old request failed."));
		await confirmation;

		expect(getDialogState()).toBe(replacement);
		expect(getDialogState()).not.toHaveProperty("error");
	});

	it("closes stale dialogs instead of surfacing failures after start requests reject", async () => {
		seed({
			api: {
				startRename: rejectingStartRename(() => showTab({ connectionId: "other-connection" as ConnectionId })),
			},
			dialog: renameDialog(),
		});

		await confirmRename();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(RENAME_SELECTION_CHANGED_STATUS);
	});

	it("does not apply a failed request to a later dialog attempt", async () => {
		const { pending, startRename } = pendingStartRename();
		seed({ api: { startRename }, dialog: renameDialog() });

		const pendingConfirmation = confirmRename();
		await vi.waitFor(() => expect(startRename).toHaveBeenCalledOnce());
		const laterDialog = renameDialog({
			destinationPrefix: "later/",
			singleObjectName: "later.txt",
		});
		setDialog(laterDialog);
		pending.reject(new Error("Queue unavailable."));
		await pendingConfirmation;

		expect(getDialogState()).toBe(laterDialog);
		expect(getObjectPage().status).toBe("Ready.");
	});
});

describe("confirmRename across app sessions", () => {
	it("accepts the same dialog again after a session ended with its request in flight", async () => {
		const { startRename } = pendingStartRename();
		const dialog = renameDialog();
		seed({ api: { startRename }, dialog });
		void confirmRename();
		expect(startRename).toHaveBeenCalledOnce();

		resetAppSession();
		const api = seed({ dialog });
		await confirmRename();

		expect(api.startRename).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

describe("confirmRename queued single-object rename", () => {
	it.each([
		{ label: "no active tab", leave: () => setRendererSnapshot(undefined) },
		{ label: "another tab", leave: () => showTab({ id: "other-tab" as TabId }) },
		{ label: "another connection", leave: () => showTab({ connectionId: "other-connection" as ConnectionId }) },
		{ label: "another bucket", leave: () => showTab({ bucket: "other-bucket" }) },
		{ label: "another prefix", leave: () => showTab({ prefix: "other/" }) },
	])("reports nothing with $label once the rename is queued", async ({ leave }) => {
		const { pending, startRename } = pendingStartRename();
		seed({ api: { startRename }, dialog: renameDialog() });
		openMenus();

		const confirmation = confirmRename();
		leave();
		pending.resolve(makeOperationReport("operation-1", "rename"));
		await confirmation;

		expect(getObjectPage().status).toBe("Ready.");
		expect(contextMenuStore.state.contextMenu).toBeDefined();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it.each(["cancel", "skip", "overwrite"] as const)(
		"keeps loaded rows and selection unchanged for queued %s renames",
		async (remoteConflictPolicy) => {
			const destinationRow: ObjectRow = {
				id: "object:docs/archive.txt",
				type: "object",
				key: "docs/archive.txt",
				displayName: "archive.txt",
				size: 96,
			};
			seed({
				dialog: renameDialog({ remoteConflictPolicy }),
				rows: [objectRow, destinationRow],
				selectedRows: [objectRow],
			});
			const tab = getRendererActiveTab();
			openMenus();

			await confirmRename();

			expect(getObjectPage().rows).toEqual([objectRow, destinationRow]);
			expect(getObjectPage().status).toBe(RENAME_QUEUED_STATUS);
			expect(getRendererActiveTab()).toBe(tab);
			expect(tab).toMatchObject({ selectedKeys: [objectRow.key], selectedRowIds: [objectRow.id] });
			expect(contextMenuStore.state.contextMenu).toBeUndefined();
		},
	);

	it("closes the object context menu and leaves the other menus open", async () => {
		seed({ dialog: renameDialog() });
		openMenus();

		await confirmRename();

		expect(contextMenuStore.state.contextMenu).toBeUndefined();
		expect(contextMenuStore.state.workspaceContextMenu).toBeDefined();
	});
});

describe("buildObjectRenameDialogState", () => {
	it("returns no dialog without a source or rows", () => {
		expect(buildObjectRenameDialogState({ rows: [objectRow], source: undefined })).toBeUndefined();
		expect(buildObjectRenameDialogState({ rows: [], source })).toBeUndefined();
	});

	it("builds a single-object rename dialog only for move single-object mode", () => {
		expect(
			buildObjectRenameDialogState({
				mode: "single-object",
				rows: [objectRow],
				source,
			}),
		).toMatchObject({
			kind: "rename",
			destinationBucket: source.bucket,
			destinationPrefix: "docs/",
			operation: "move",
			remoteConflictPolicy: "cancel",
			singleObjectName: "report.txt",
			typed: "",
			typedTarget: undefined,
			typedValue: undefined,
		});
		expect(
			buildObjectRenameDialogState({
				mode: "single-object",
				operation: "copy",
				rows: [objectRow],
				source,
			})?.singleObjectName,
		).toBeUndefined();
	});

	it.each([
		{
			caseName: "uses prefix typed confirmation for one selected prefix",
			rows: [prefixRow],
			expectedTypedTarget: "prefix",
			expectedTypedValue: "docs/photos/",
		},
		{
			caseName: "uses bucket typed confirmation for multiple selected prefixes",
			rows: [prefixRow, videosPrefixRow],
			expectedTypedTarget: "bucket",
			expectedTypedValue: source.bucket,
		},
	])("$caseName", ({ rows, expectedTypedTarget, expectedTypedValue }) => {
		expect(buildObjectRenameDialogState({ rows, source })).toMatchObject({
			typedTarget: expectedTypedTarget,
			typedValue: expectedTypedValue,
		});
	});

	it("passes selected rows through unchanged", () => {
		const rows = [{ ...objectRow, id: "object:docs/a.txt" }, prefixRow];
		expect(buildObjectRenameDialogState({ operation: "copy", rows, source })?.rows).toBe(rows);
	});

	it("gives every dialog its own attempt id", () => {
		const first = buildObjectRenameDialogState({ rows: [objectRow], source });
		const second = buildObjectRenameDialogState({ rows: [objectRow], source });

		expect(second!.attemptId).toBeGreaterThan(first!.attemptId);
	});
});

describe("confirmRename status messages", () => {
	const batchDialog = (operation: "copy" | "move") =>
		renameDialog({ operation, destinationPrefix: "archive/", singleObjectName: undefined });

	it.each([
		{
			label: "copy",
			dialog: () => batchDialog("copy"),
			stale: "Copy selection changed. Select the items again to copy.",
			failure: "Copy could not be queued: access denied",
		},
		{
			label: "move",
			dialog: () => batchDialog("move"),
			stale: "Move selection changed. Select the items again to move.",
			failure: "Move could not be queued: access denied",
		},
		{
			label: "single-object rename",
			dialog: () => renameDialog(),
			stale: RENAME_SELECTION_CHANGED_STATUS,
			failure: "Rename start failed: access denied",
		},
	])("names the $label in its stale and start-failure statuses", async ({ dialog, stale, failure }) => {
		seed({ dialog: dialog() });
		showTab({ prefix: "other/" });
		await confirmRename();
		expect(getObjectPage().status).toBe(stale);

		seed({
			api: {
				startRename: vi.fn<StartRename>(async () => {
					throw new Error("access denied");
				}),
			},
			dialog: dialog(),
		});
		await confirmRename();
		expect(getObjectPage().status).toBe(failure);
		expect(getDialogState()).toMatchObject({ kind: "rename", error: failure });
	});
});

describe("confirmRename plans", () => {
	it("queues multi-row copies with prefix items and no single-object status", async () => {
		const api = seed({
			dialog: renameDialog({
				rows: [objectRow, prefixRow],
				operation: "copy",
				destinationBucket: "archive-bucket",
				destinationPrefix: "archive/",
				remoteConflictPolicy: "skip",
				singleObjectName: undefined,
			}),
		});

		await confirmRename();

		expect(api.startRename).toHaveBeenCalledWith(
			connectionId,
			expect.objectContaining({
				operation: "copy",
				sourceBucket: source.bucket,
				destinationBucket: "archive-bucket",
				sourcePrefix: "docs/photos/",
				destinationPrefix: "archive/",
				remoteConflictPolicy: "skip",
				items: [
					expect.objectContaining({
						sourceKey: "docs/report.txt",
						destinationKey: "archive/report.txt",
						deleteOriginalAfterCopy: false,
					}),
				],
				prefixItems: [
					expect.objectContaining({
						sourcePrefix: "docs/photos/",
						destinationPrefix: "archive/",
					}),
				],
			}),
		);
		expect(getObjectPage().status).toBe("Ready.");
		expect(getDialogState()).toEqual({ kind: "none" });
	});
});

/**
 * Shows the listing the rename fixtures are opened from, with `selectedRows`
 * selected in it and `dialog` open over it.
 */
function seed(
	options: {
		api?: Partial<BuckyApi>;
		dialog?: DialogState;
		rows?: ObjectRow[];
		selectedRows?: ObjectRow[];
		tab?: Partial<BrowseTabState>;
	} = {},
): BuckyApi {
	const selectedRows = options.selectedRows ?? [objectRow];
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
	setObjectPage({
		rows: options.rows ?? [objectRow, siblingRow, prefixRow],
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	});
	setDialog(options.dialog ?? { kind: "none" });
	return installMockApi(snapshot, options.api);
}

function showTab(overrides: Partial<BrowseTabState>): void {
	setRendererSnapshot(makeSnapshot(makeState({ prefix: source.prefix, loaded: true, ...overrides })));
}

/** Opens the object context menu together with the workspace one, which the app itself never shows at once. */
function openMenus(): void {
	contextMenuStore.setState(() => ({
		contextMenu: { x: 1, y: 1, source, rows: [objectRow] },
		workspaceContextMenu: { x: 1, y: 1, source },
	}));
}

function renameDialog(overrides: Partial<RenameDialogState> = {}): RenameDialogState {
	return {
		kind: "rename",
		attemptId: 1,
		rows: [objectRow],
		source,
		operation: "move",
		destinationBucket: source.bucket,
		destinationPrefix: source.prefix,
		remoteConflictPolicy: "cancel",
		singleObjectName: "archive.txt",
		typed: "",
		...overrides,
	};
}
