/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { UploadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
	DROPPED_UPLOAD_NO_PATHS_STATUS,
	UPLOAD_QUEUED_STATUS,
	droppedUploadInspectionFailedObjectPage,
	droppedUploadNoPathsObjectPage,
	droppedUploadPayload,
	hasUploadDragPayload,
	isUploadDragLeaveInside,
	optimisticUploadLoadedRowsStatus,
	optimisticUploadObjectPage,
	uploadDialogState,
	uploadDragLeavePlan,
	uploadDragOverPlan,
	uploadDropPlan,
	uploadFileSelectionFailedObjectPage,
	uploadQueuedObjectPage,
	uploadStartFailedObjectPage,
	uploadStartRequest,
	usableUploadEntries,
} from "./uploadActions.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "configs/",
};
const existingRow: ObjectRow = {
	id: "object:configs/app.json",
	type: "object",
	key: "configs/app.json",
	displayName: "app.json",
	size: 128,
	lastModified: "2026-08-25T12:00:00.000Z",
	etag: '"loaded-etag"',
	storageClass: "STANDARD",
	contentType: "application/json",
};

describe("upload request state", () => {
	it("keeps usable upload entries without trimming or deduplicating selected values", () => {
		expect(
			usableUploadEntries([
				{ path: "", kind: "file" },
				{ path: " ", kind: "directory" },
				{ path: "\t", kind: "file" },
				{ path: "/tmp/site", kind: "directory" },
				{ path: " /tmp/spaced ", kind: "file" },
			]),
		).toEqual([
			{ path: "/tmp/site", kind: "directory" },
			{ path: " /tmp/spaced ", kind: "file" },
		]);
	});

	it("builds upload dialog state from usable entries", () => {
		expect(
			uploadDialogState(
				[
					{ path: "", kind: "file" },
					{ path: "/tmp/site", kind: "directory" },
				],
				source,
			),
		).toEqual({
			kind: "upload",
			entries: [{ path: "/tmp/site", kind: "directory" }],
			source,
			prefix: "configs/",
			conflictPolicy: "overwrite",
		});
		expect(
			uploadDialogState(
				[
					{ path: "", kind: "file" },
					{ path: " ", kind: "directory" },
				],
				source,
			),
		).toBeUndefined();
	});

	it("builds upload start requests from dialog state", () => {
		const dialog = uploadDialogState([{ path: "/tmp/site", kind: "directory" }], source);

		expect(dialog ? uploadStartRequest({ ...dialog, conflictPolicy: "skip" }) : undefined).toEqual({
			connectionId,
			bucket: "example-backups",
			prefix: "configs/",
			paths: ["/tmp/site"],
			conflictPolicy: "skip",
		});
	});

	it("builds upload failure object-page states without dropping rows", () => {
		expect(uploadFileSelectionFailedObjectPage(objectPage(), new Error("Portal unavailable."))).toEqual({
			...objectPage(),
			status: "Upload file selection failed: Portal unavailable.",
		});
		expect(uploadStartFailedObjectPage(objectPage(), new Error("Queue unavailable."))).toEqual({
			...objectPage(),
			status: "Upload start failed: Queue unavailable.",
		});
		expect(droppedUploadInspectionFailedObjectPage(objectPage(), new Error("Local file access denied."))).toEqual({
			...objectPage(),
			status: "Dropped upload inspection failed: Local file access denied.",
		});
		expect(droppedUploadNoPathsObjectPage(objectPage())).toEqual({
			...objectPage(),
			status: DROPPED_UPLOAD_NO_PATHS_STATUS,
		});
	});
});

describe("upload optimistic state", () => {
	it("builds queued upload statuses", () => {
		expect(UPLOAD_QUEUED_STATUS).toBe("Upload queued.");
		expect(optimisticUploadLoadedRowsStatus(0)).toBe("Upload queued.");
		expect(optimisticUploadLoadedRowsStatus(-1)).toBe("Upload queued.");
		expect(optimisticUploadLoadedRowsStatus(1)).toBe("Upload queued; added 1 loaded row.");
		expect(optimisticUploadLoadedRowsStatus(2)).toBe("Upload queued; added 2 loaded rows.");
		expect(optimisticUploadLoadedRowsStatus(1000)).toBe("Upload queued; added 1,000 loaded rows.");
	});

	it("preserves rows and only updates status for stale or basename-free uploads", () => {
		expect(uploadQueuedObjectPage(objectPage())).toEqual({
			...objectPage(),
			status: "Upload queued.",
		});
		expect(
			optimisticUploadObjectPage(objectPage(), uploadDialog({ entries: [{ path: "/", kind: "directory" }] })),
		).toEqual({
			...objectPage(),
			status: "Upload queued.",
		});
	});

	it("adds optimistic rows after existing rows", () => {
		expect(
			optimisticUploadObjectPage(
				objectPage(),
				uploadDialog({ entries: [{ path: "/tmp/uploads/new-upload.json", kind: "file" }] }),
			),
		).toEqual({
			...objectPage(),
			rows: [
				existingRow,
				{
					id: "object:configs/new-upload.json",
					type: "object",
					key: "configs/new-upload.json",
					displayName: "new-upload.json",
				},
			],
			status: "Upload queued; added 1 loaded row.",
		});
	});

	it("adds optimistic directory prefixes with refreshed-row identity", () => {
		expect(
			optimisticUploadObjectPage(
				objectPage(),
				uploadDialog({ entries: [{ path: "/tmp/uploads/site", kind: "directory" }] }),
			),
		).toEqual({
			...objectPage(),
			rows: [
				existingRow,
				{
					id: "prefix:configs/site/",
					type: "prefix",
					key: "configs/site/",
					displayName: "site",
				},
			],
			status: "Upload queued; added 1 loaded row.",
		});
	});

	it("deduplicates optimistic rows by remote key while preserving merge order", () => {
		expect(
			optimisticUploadObjectPage(
				objectPage(),
				uploadDialog({
					entries: [
						{ path: "/tmp/uploads/site-a/report.json", kind: "file" },
						{ path: "/tmp/uploads/site-b/report.json", kind: "file" },
						{ path: "/tmp/uploads/second.json", kind: "file" },
					],
				}),
			),
		).toEqual({
			...objectPage(),
			rows: [
				existingRow,
				{
					id: "object:configs/report.json",
					type: "object",
					key: "configs/report.json",
					displayName: "report.json",
				},
				{
					id: "object:configs/second.json",
					type: "object",
					key: "configs/second.json",
					displayName: "second.json",
				},
			],
			status: "Upload queued; added 2 loaded rows.",
		});
	});

	it("preserves loaded row details when an optimistic upload targets the same row", () => {
		expect(
			optimisticUploadObjectPage(
				objectPage(),
				uploadDialog({ entries: [{ path: "/tmp/uploads/app.json", kind: "file" }] }),
			),
		).toEqual({
			...objectPage(),
			rows: [existingRow],
			status: "Upload queued.",
		});
	});
});

describe("upload drop state", () => {
	it("detects file drag payloads by exact DataTransfer type", () => {
		expect(hasUploadDragPayload(["Files"])).toBe(true);
		expect(hasUploadDragPayload(["text/plain", "Files"])).toBe(true);
		expect(hasUploadDragPayload(["files"])).toBe(false);
		expect(hasUploadDragPayload(["text/plain"])).toBe(false);
	});

	it("detects drag-leave events that remain inside the current target", () => {
		const container = document.createElement("div");
		const child = document.createElement("button");
		const outside = document.createElement("span");
		container.append(child);

		expect(isUploadDragLeaveInside(container, child)).toBe(true);
		expect(isUploadDragLeaveInside(container, outside)).toBe(false);
		expect(isUploadDragLeaveInside(container, null)).toBe(false);
		expect(isUploadDragLeaveInside({} as EventTarget, child)).toBe(false);
	});

	it("plans drag feedback only for file payloads with an active upload target", () => {
		expect(uploadDragOverPlan({ hasUploadTarget: true, types: ["Files"] })).toEqual({
			dropEffect: "copy",
			kind: "show-drag-feedback",
			preventDefault: true,
		});
		expect(uploadDragOverPlan({ hasUploadTarget: false, types: ["Files"] })).toEqual({
			kind: "noop",
			preventDefault: false,
		});
		expect(uploadDragOverPlan({ hasUploadTarget: true, types: ["text/plain"] })).toEqual({
			kind: "noop",
			preventDefault: false,
		});
	});

	it("plans drag feedback clearing only when leaving the drop target", () => {
		const container = document.createElement("div");
		const child = document.createElement("button");
		container.append(child);

		expect(uploadDragLeavePlan(container, child)).toEqual({ kind: "noop" });
		expect(uploadDragLeavePlan(container, null)).toEqual({ kind: "clear-drag-feedback" });
	});

	it("extracts files and directory-capable items from dropped data transfer", () => {
		const file = new File(["content"], "upload.txt");
		const item = {
			kind: "file",
			getAsFile: vi.fn<() => File | null>(() => file),
		} as unknown as DataTransferItem;

		expect(droppedUploadPayload({ files: [file], items: [item] })).toEqual({
			files: [file],
			items: [item],
		});
		expect(droppedUploadPayload({ files: [file] })).toEqual({
			files: [file],
			items: [],
		});
		expect(item.getAsFile).not.toHaveBeenCalled();
	});

	it("plans dropped path inspection only for file payloads with an active upload target", () => {
		const file = new File(["content"], "upload.txt");
		const item = {
			kind: "file",
			getAsFile: vi.fn<() => File | null>(() => file),
		} as unknown as DataTransferItem;

		expect(
			uploadDropPlan({
				dataTransfer: { files: [file], items: [item], types: ["Files"] },
				hasUploadTarget: true,
			}),
		).toEqual({
			kind: "inspect-dropped-paths",
			payload: { files: [file], items: [item] },
			preventDefault: true,
		});
		expect(
			uploadDropPlan({
				dataTransfer: { files: [file], types: ["Files"] },
				hasUploadTarget: false,
			}),
		).toEqual({ kind: "noop", preventDefault: false });
		expect(
			uploadDropPlan({
				dataTransfer: { files: [file], types: ["text/plain"] },
				hasUploadTarget: true,
			}),
		).toEqual({ kind: "noop", preventDefault: false });
	});
});

function uploadDialog(overrides: Partial<UploadDialogState> = {}): UploadDialogState {
	return {
		kind: "upload",
		source,
		prefix: "configs/",
		entries: [{ path: "/tmp/uploads/new-upload.json", kind: "file" }],
		conflictPolicy: "overwrite",
		...overrides,
	};
}

function objectPage(): ObjectPageState {
	return {
		rows: [existingRow],
		isTruncated: false,
		loading: false,
		status: "Loaded configs.",
		fullyLoaded: true,
	};
}
