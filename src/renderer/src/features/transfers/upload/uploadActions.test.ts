/* @vitest-environment happy-dom */
import type { DragEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState, LocalUploadEntry } from "../../../../../shared/types.js";
import { appUiStore, setDraggingUpload } from "../../../state/appUiStore.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { DialogState, UploadDialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { getObjectPage, setObjectPage, type ObjectPageState } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { nextTick } from "../../../test/appTestAsync.js";
import { connectionId, makeOperationReport, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	confirmUpload,
	handleUploadDragLeave,
	handleUploadDragOver,
	handleUploadDrop,
	requestUpload,
} from "./uploadActions.js";

interface UploadDropPayload {
	files: File[];
	items?: DataTransferItem[];
}

const STALE_UPLOAD_TARGET_STATUS = "Upload target changed. Choose the files or folders again to upload.";

type ChooseUploadPaths = BuckyApi["chooseUploadPaths"];
type DroppedFilePaths = BuckyApi["droppedFilePaths"];
type StartUpload = BuckyApi["startUpload"];

const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "configs/",
};

const stalePage = { ...objectPage(), status: STALE_UPLOAD_TARGET_STATUS };

describe("requestUpload", () => {
	it("does not request uploads without a default or explicit source", async () => {
		const api = seed({ tab: null });
		const page = getObjectPage();

		await requestUpload();

		expect(api.chooseUploadPaths).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
	});

	it("opens an upload dialog from provided paths and explicit sources", async () => {
		const api = seed();

		await requestUpload(
			[
				{ path: "", kind: "file" },
				{ path: "/tmp/new.json", kind: "file" },
				{ path: " ", kind: "directory" },
			],
			source,
		);

		expect(api.chooseUploadPaths).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual(uploadDialog({ entries: [{ path: "/tmp/new.json", kind: "file" }] }));
		expect(getObjectPage()).toEqual(objectPage());
	});

	it("opens an upload dialog from picker selections", async () => {
		const api = seed();

		await requestUpload();

		expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual(uploadDialog({ entries: [{ path: "/tmp/new.json", kind: "file" }] }));
	});

	it("ignores picker selections with no usable paths", async () => {
		const api = seed({
			api: {
				chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => [
					{ path: "", kind: "file" },
					{ path: " ", kind: "directory" },
					{ path: "\t", kind: "file" },
				]),
			},
		});
		const page = getObjectPage();

		await requestUpload();

		expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
	});

	it("records picker failures on the current object page", async () => {
		seed({
			api: {
				chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
					throw new Error("Portal picker unavailable.");
				}),
			},
		});

		await requestUpload();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Upload file selection failed: Portal picker unavailable.");
	});

	it("closes stale upload requests after picker success or failure", async () => {
		seed({
			api: {
				chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
					showTab({ prefix: "other/" });
					return [{ path: "/tmp/new.json", kind: "file" }];
				}),
			},
		});

		await requestUpload();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(STALE_UPLOAD_TARGET_STATUS);

		seed({
			api: {
				chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
					setRendererSnapshot(undefined);
					throw new Error("Portal picker unavailable.");
				}),
			},
		});

		await requestUpload();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(STALE_UPLOAD_TARGET_STATUS);
	});

	it("preserves an unrelated dialog while reporting a stale picker result", async () => {
		const unrelatedDialog = uploadDialog({ source: { ...source, bucket: "logs" } });
		seed({
			api: {
				chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => {
					showTab({ bucket: "logs" });
					setDialog(unrelatedDialog);
					return [{ path: "/tmp/new.json", kind: "file" }];
				}),
			},
		});

		await requestUpload();

		expect(getDialogState()).toBe(unrelatedDialog);
		expect(getObjectPage()).toEqual(stalePage);
	});

	it("keeps the newest same-target picker review when an older picker settles later", async () => {
		const older = Promise.withResolvers<LocalUploadEntry[]>();
		const newer = Promise.withResolvers<LocalUploadEntry[]>();
		seed({
			api: {
				chooseUploadPaths: vi
					.fn<ChooseUploadPaths>()
					.mockImplementationOnce(() => older.promise)
					.mockImplementationOnce(() => newer.promise),
			},
		});

		const olderRequest = requestUpload();
		const newerRequest = requestUpload();
		newer.resolve([{ path: "/tmp/newer.json", kind: "file" }]);
		await newerRequest;
		const newerDialog = getDialogState();
		older.resolve([{ path: "/tmp/older.json", kind: "file" }]);
		await olderRequest;

		expect(newerDialog).toEqual(uploadDialog({ entries: [{ path: "/tmp/newer.json", kind: "file" }] }));
		expect(getDialogState()).toBe(newerDialog);
	});
});

describe("confirmUpload", () => {
	it("does not confirm when the active dialog is not an upload", async () => {
		const api = seed();
		const page = getObjectPage();

		await confirmUpload();

		expect(api.startUpload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
	});

	it.each([
		{ name: "another location is active", leave: () => showTab({ prefix: "other/" }) },
		{ name: "no tab is active", leave: () => setRendererSnapshot(undefined) },
	])("does not start uploads from stale dialogs when $name", async ({ leave }) => {
		const api = seed({ dialog: uploadDialog() });
		leave();

		await confirmUpload();

		expect(api.startUpload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(stalePage);
	});

	it("does not start uploads with duplicate derived destinations", async () => {
		const dialog = uploadDialog({
			entries: [
				{ path: "/tmp/alpha/report.json", kind: "file" },
				{ path: "/tmp/beta/report.json", kind: "file" },
			],
		});
		const api = seed({ dialog });

		await confirmUpload();

		expect(api.startUpload).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual(dialog);
		expect(getObjectPage()).toEqual(objectPage());
	});

	it("starts uploads, closes the matching dialog, and applies optimistic rows", async () => {
		const api = seed({
			dialog: uploadDialog({
				entries: [{ path: "/tmp/new.json", kind: "file" }],
				conflictPolicy: "skip",
			}),
		});

		await confirmUpload();

		expect(api.startUpload).toHaveBeenCalledOnce();
		expect(api.startUpload).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			prefix: "configs/",
			paths: ["/tmp/new.json"],
			conflictPolicy: "skip",
		});
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().rows.map((row) => row.key)).toEqual(["configs/app.json", "configs/new.json"]);
		expect(getObjectPage().status).toBe("Upload queued; added 1 loaded row.");
	});

	it.each([
		{
			name: "several new rows",
			entries: [
				{ path: "/tmp/site", kind: "directory" },
				{ path: " /tmp/second.json", kind: "file" },
			] satisfies LocalUploadEntry[],
			rowIds: ["object:configs/app.json", "prefix:configs/site/", "object:configs/second.json"],
			status: "Upload queued; added 2 loaded rows.",
		},
		{
			name: "an object that is already loaded, keeping the loaded row",
			entries: [{ path: "/tmp/uploads/app.json", kind: "file" }] satisfies LocalUploadEntry[],
			rowIds: ["object:configs/app.json"],
			status: "Upload queued.",
		},
		{
			name: "a path without a name to list",
			entries: [{ path: "/", kind: "directory" }] satisfies LocalUploadEntry[],
			rowIds: ["object:configs/app.json"],
			status: "Upload queued.",
		},
	])("reports a queued upload of $name", async ({ entries, rowIds, status }) => {
		const loaded = objectPage().rows[0];
		seed({ dialog: uploadDialog({ entries }) });

		await confirmUpload();

		expect(getObjectPage().rows.map((row) => row.id)).toEqual(rowIds);
		expect(getObjectPage().rows[0]).toEqual(loaded);
		expect(getObjectPage().status).toBe(status);
	});

	it("adds no rows to another location once the upload is queued", async () => {
		seed({
			dialog: uploadDialog(),
			api: {
				startUpload: vi.fn<StartUpload>(async () => {
					showTab({ prefix: "other/" });
					return makeOperationReport("op-upload", "upload");
				}),
			},
		});

		await confirmUpload();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({ ...objectPage(), status: "Upload queued." });
	});

	it("keeps changed dialogs open after successful upload starts", async () => {
		const changedDialog = uploadDialog({ conflictPolicy: "skip" });
		const api = seed({
			dialog: uploadDialog(),
			api: {
				startUpload: vi.fn<StartUpload>(async () => {
					setDialog(changedDialog);
					return makeOperationReport("op-upload", "upload");
				}),
			},
		});

		await confirmUpload();

		expect(api.startUpload).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual(changedDialog);
		expect(getObjectPage().status).toBe("Upload queued; added 1 loaded row.");
	});

	it("keeps the upload dialog open when starting the upload fails on the same target", async () => {
		const api = seed({
			dialog: uploadDialog(),
			api: {
				startUpload: vi.fn<StartUpload>(async () => {
					throw new Error("Upload queue unavailable.");
				}),
			},
		});

		await confirmUpload();

		expect(api.startUpload).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual(uploadDialog({ error: "Upload start failed: Upload queue unavailable." }));
		expect(getObjectPage().status).toBe("Upload start failed: Upload queue unavailable.");
	});

	it("closes stale upload dialogs after failed upload starts", async () => {
		const api = seed({
			dialog: uploadDialog(),
			api: {
				startUpload: vi.fn<StartUpload>(async () => {
					showTab({ prefix: "other/" });
					throw new Error("Upload queue unavailable.");
				}),
			},
		});

		await confirmUpload();

		expect(api.startUpload).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(STALE_UPLOAD_TARGET_STATUS);
	});

	it("keeps a changed dialog open when a failed upload start finds its target stale", async () => {
		const changedDialog = uploadDialog({ conflictPolicy: "skip" });
		seed({
			dialog: uploadDialog(),
			api: {
				startUpload: vi.fn<StartUpload>(async () => {
					setDialog(changedDialog);
					setRendererSnapshot(undefined);
					throw new Error("Upload queue unavailable.");
				}),
			},
		});

		await confirmUpload();

		expect(getDialogState()).toEqual(changedDialog);
		expect(getObjectPage().status).toBe(STALE_UPLOAD_TARGET_STATUS);
	});
});

describe("handleUploadDrop", () => {
	it("inspects dropped file paths and opens the upload review for resolved paths", async () => {
		const payload = uploadDropPayload();
		const api = seed({
			api: { droppedFilePaths: vi.fn<DroppedFilePaths>(async () => [{ path: "/tmp/app.json", kind: "file" }]) },
		});
		const event = dropEvent(payload);
		setDraggingUpload(true);

		handleUploadDrop(event);
		await nextTick();

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(appUiStore.state.draggingUpload).toBe(false);
		expect(api.droppedFilePaths).toHaveBeenCalledWith(payload.files, payload.items);
		expect(getDialogState()).toEqual(uploadDialog({ entries: [{ path: "/tmp/app.json", kind: "file" }] }));
		expect(getObjectPage().status).toBe("Loaded configs.");
	});

	it("ignores drops that carry no files or have no upload target", async () => {
		const api = seed();
		const textDrop = dropEvent(uploadDropPayload(), ["text/plain"]);

		handleUploadDrop(textDrop);
		setRendererSnapshot(undefined);
		const untargetedDrop = dropEvent();
		handleUploadDrop(untargetedDrop);
		await nextTick();

		expect(textDrop.preventDefault).not.toHaveBeenCalled();
		expect(untargetedDrop.preventDefault).not.toHaveBeenCalled();
		expect(api.droppedFilePaths).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("records inspection failures on the object page", async () => {
		seed({
			api: {
				droppedFilePaths: vi.fn<DroppedFilePaths>(async () => {
					throw new Error("Local file access denied.");
				}),
			},
		});

		handleUploadDrop(dropEvent());
		await nextTick();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Dropped upload inspection failed: Local file access denied.");
	});

	it("records dropped uploads that expose no local paths", async () => {
		seed({ api: { droppedFilePaths: vi.fn<DroppedFilePaths>(async () => []) } });

		handleUploadDrop(dropEvent());
		await nextTick();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Dropped items did not expose local paths for upload.");
	});

	it("ignores older same-target drop inspection after a newer review opens", async () => {
		const older = Promise.withResolvers<LocalUploadEntry[]>();
		seed({
			api: {
				droppedFilePaths: vi
					.fn<DroppedFilePaths>()
					.mockImplementationOnce(() => older.promise)
					.mockResolvedValueOnce([{ path: "/tmp/newer.json", kind: "file" }]),
			},
		});

		handleUploadDrop(dropEvent());
		handleUploadDrop(dropEvent());
		await nextTick();
		const newerDialog = getDialogState();
		older.resolve([{ path: "/tmp/older.json", kind: "file" }]);
		await nextTick();

		expect(newerDialog).toEqual(uploadDialog({ entries: [{ path: "/tmp/newer.json", kind: "file" }] }));
		expect(getDialogState()).toBe(newerDialog);
	});

	it.each([
		{
			name: "empty",
			settle: (): LocalUploadEntry[] => [],
		},
		{
			name: "failed",
			settle: (): LocalUploadEntry[] => {
				throw new Error("Local file access denied.");
			},
		},
	])("guards $name inspection settlements after the destination changes", async ({ settle }) => {
		seed({
			api: {
				droppedFilePaths: vi.fn<DroppedFilePaths>(async () => {
					setRendererSnapshot(undefined);
					return settle();
				}),
			},
		});

		handleUploadDrop(dropEvent());
		await nextTick();

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe(STALE_UPLOAD_TARGET_STATUS);
	});
});

describe("upload drag feedback", () => {
	it("shows drag feedback for file drags over an upload target", () => {
		seed();
		const event = dropEvent();

		handleUploadDragOver(event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(event.dataTransfer.dropEffect).toBe("copy");
		expect(appUiStore.state.draggingUpload).toBe(true);
	});

	it.each([
		{ name: "text drags", types: ["text/plain"], tab: undefined },
		{ name: "a payload type that only resembles files", types: ["files"], tab: undefined },
		{ name: "file drags with no upload target", types: ["Files"], tab: null },
	])("clears drag feedback for $name", ({ types, tab }) => {
		seed({ tab });
		setDraggingUpload(true);
		const event = dropEvent(uploadDropPayload(), types);

		handleUploadDragOver(event);

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(appUiStore.state.draggingUpload).toBe(false);
	});

	it("clears drag feedback only when the drag leaves the drop target", () => {
		seed();
		const container = document.createElement("div");
		const child = document.createElement("button");
		container.append(child);
		setDraggingUpload(true);

		handleUploadDragLeave({ currentTarget: container, relatedTarget: child } as unknown as DragEvent<HTMLElement>);
		expect(appUiStore.state.draggingUpload).toBe(true);

		handleUploadDragLeave({ currentTarget: container, relatedTarget: null } as unknown as DragEvent<HTMLElement>);
		expect(appUiStore.state.draggingUpload).toBe(false);
	});
});

function seed(
	options: {
		api?: Partial<BuckyApi>;
		dialog?: DialogState;
		tab?: null;
	} = {},
): BuckyApi {
	const snapshot = makeSnapshot(makeState({ prefix: "configs/" }));
	setRendererSnapshot(options.tab === null ? undefined : snapshot);
	setObjectPage(objectPage());
	setDialog(options.dialog ?? { kind: "none" });
	return installMockApi(snapshot, {
		chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => [{ path: "/tmp/new.json", kind: "file" }]),
		startUpload: vi.fn<StartUpload>(async () => makeOperationReport("op-upload", "upload")),
		...options.api,
	});
}

function showTab(patch: Partial<BrowseTabState>): void {
	setRendererSnapshot(makeSnapshot(makeState({ prefix: "configs/", ...patch })));
}

function dropEvent(payload: UploadDropPayload = uploadDropPayload(), types: string[] = ["Files"]) {
	return {
		dataTransfer: { dropEffect: "none", files: payload.files, items: payload.items, types },
		preventDefault: vi.fn<() => void>(),
	} as unknown as DragEvent<HTMLElement>;
}

function uploadDropPayload(): UploadDropPayload {
	return {
		files: [{ name: "app.json" } as File],
		items: [{ kind: "file" } as DataTransferItem],
	};
}

function uploadDialog(overrides: Partial<UploadDialogState> = {}): UploadDialogState {
	return {
		kind: "upload",
		entries: [{ path: "/tmp/new.json", kind: "file" }],
		source,
		prefix: "configs/",
		conflictPolicy: "overwrite",
		...overrides,
	};
}

function objectPage(): ObjectPageState {
	return {
		rows: [
			{
				id: "object:configs/app.json",
				type: "object",
				key: "configs/app.json",
				displayName: "app.json",
			},
		],
		isTruncated: false,
		loading: false,
		status: "Loaded configs.",
		fullyLoaded: true,
	};
}
