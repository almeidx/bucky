/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import type { BrowseTabState, NormalizedError, ObjectRow } from "../../../../../../shared/types.js";
import { contextMenuStore, showContextMenu } from "../../../../state/contextMenuStore.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState } from "../../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../../state/dialogStore.js";
import { getObjectPage, setObjectPage } from "../../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../../test/appTestFixtures.js";
import { installMockApi } from "../../../../test/appTestRender.js";
import { confirmCreateObject, openCreateObjectDialog } from "./objectCreation.js";

const source: DialogSource = { tabId, connectionId, bucket: "example-backups", prefix: "docs/" };

describe("objectCreation", () => {
	it("opens a captured creation source after dismissing menus", () => {
		seed();
		showContextMenu({ x: 1, y: 1, source, rows: [] });

		openCreateObjectDialog("folder");

		expect(contextMenuStore.state).toEqual({});
		expect(getDialogState()).toEqual({ kind: "create-object", objectKind: "folder", name: "", source });
	});

	it("creates with an atomic cancel policy and inserts the returned row immediately", async () => {
		const row = objectRow("prefix", "docs/notes/");
		const api = seed({
			dialog: createDialog("notes", "folder"),
			api: { createObject: vi.fn<BuckyApi["createObject"]>(async () => row) },
		});

		await confirmCreateObject();

		expect(api.createObject).toHaveBeenCalledWith({
			connectionId,
			bucket: source.bucket,
			prefix: "docs/",
			name: "notes",
			kind: "folder",
			conflictPolicy: "cancel",
		});
		expect(getObjectPage().rows).toContainEqual(row);
		expect(getObjectPage().status).toBe("Created folder “notes”.");
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("reports invalid and already-loaded names without calling the API", async () => {
		const invalid = seed({ dialog: createDialog("nested/name", "text-file") });
		await confirmCreateObject();
		expect(invalid.createObject).not.toHaveBeenCalled();
		expect(getDialogState()).toMatchObject({
			kind: "create-object",
			error: "Names cannot contain a slash.",
		});

		const duplicate = seed({
			dialog: createDialog("existing.txt", "text-file"),
			rows: [objectRow("object", "docs/existing.txt")],
		});
		await confirmCreateObject();
		expect(duplicate.createObject).not.toHaveBeenCalled();
		expect(getDialogState()).toMatchObject({
			kind: "create-object",
			error: "A file named “existing.txt” already exists in this location.",
		});
	});

	it("keeps provider conflicts in the dialog and preserves the current rows", async () => {
		const conflict = {
			category: "precondition-failed",
			title: "Name already exists",
			message: "A file named “notes.txt” already exists in this location.",
			hint: "Choose a different name.",
		} satisfies NormalizedError;
		seed({
			dialog: createDialog("notes.txt", "text-file"),
			api: { createObject: vi.fn<BuckyApi["createObject"]>(async () => Promise.reject(conflict)) },
		});
		const originalRows = getObjectPage().rows;

		await confirmCreateObject();

		expect(getDialogState()).toMatchObject({ kind: "create-object", error: conflict.message });
		expect(getObjectPage().rows).toEqual(originalRows);
		expect(getObjectPage().status).toBe(conflict.message);
	});

	it("does not create or insert into a tab whose captured location became stale", async () => {
		const beforeRequest = seed({ dialog: createDialog("notes", "folder") });
		showTab({ prefix: "other/" });

		await confirmCreateObject();

		expect(beforeRequest.createObject).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toContain("Creation location changed");

		const pending = Promise.withResolvers<ObjectRow>();
		seed({
			dialog: createDialog("notes", "folder"),
			api: { createObject: vi.fn<BuckyApi["createObject"]>(() => pending.promise) },
		});
		const confirmation = confirmCreateObject();
		showTab({ prefix: "other/" });
		pending.resolve(objectRow("prefix", "docs/notes/"));
		await confirmation;

		expect(getObjectPage().rows).toEqual([]);
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("closes the dialog without reporting a failure when the location changed before the request failed", async () => {
		const pending = Promise.withResolvers<ObjectRow>();
		seed({
			dialog: createDialog("notes", "folder"),
			api: { createObject: vi.fn<BuckyApi["createObject"]>(() => pending.promise) },
		});

		const confirmation = confirmCreateObject();
		showTab({ prefix: "other/" });
		pending.reject(new Error("Access denied"));
		await confirmation;

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("does not close a replacement dialog at the same location after completion", async () => {
		const pending = Promise.withResolvers<ObjectRow>();
		seed({
			dialog: createDialog("first.txt", "text-file"),
			api: { createObject: vi.fn<BuckyApi["createObject"]>(() => pending.promise) },
		});

		const confirmation = confirmCreateObject();
		setDialog(createDialog("second.txt", "text-file"));
		pending.resolve(objectRow("object", "docs/first.txt"));
		await confirmation;

		expect(getDialogState()).toMatchObject({ kind: "create-object", name: "second.txt" });
		expect(getObjectPage().rows).toContainEqual(objectRow("object", "docs/first.txt"));
	});

	it("does not insert a duplicate key added while creation is pending", async () => {
		const pending = Promise.withResolvers<ObjectRow>();
		seed({
			dialog: createDialog("notes", "folder"),
			api: { createObject: vi.fn<BuckyApi["createObject"]>(() => pending.promise) },
		});

		const confirmation = confirmCreateObject();
		setObjectPage((current) => ({
			...current,
			rows: [objectRow("object", "docs/notes/")],
		}));
		pending.resolve(objectRow("prefix", "docs/notes/"));
		await confirmation;

		expect(getObjectPage().rows).toEqual([objectRow("object", "docs/notes/")]);
		expect(getObjectPage().status).toBe("Created folder “notes”.");
	});
});

/** Shows the listing the dialog fixtures are opened from, with `dialog` open over it. */
function seed(options: { api?: Partial<BuckyApi>; dialog?: DialogState; rows?: ObjectRow[] } = {}): BuckyApi {
	showTab();
	setObjectPage({
		rows: options.rows ?? [],
		loading: false,
		isTruncated: false,
		fullyLoaded: true,
		status: "Ready.",
	});
	setDialog(options.dialog ?? { kind: "none" });
	return installMockApi(undefined, options.api);
}

function showTab(overrides: Partial<BrowseTabState> = {}): void {
	setRendererSnapshot(makeSnapshot(makeState({ prefix: source.prefix, ...overrides })));
}

function createDialog(
	name: string,
	objectKind: "folder" | "text-file",
): Extract<DialogState, { kind: "create-object" }> {
	return { kind: "create-object", objectKind, name, source };
}

function objectRow(type: "object" | "prefix", key: string): ObjectRow {
	return {
		id: `${type}:${key}`,
		type,
		key,
		displayName: key.split("/").filter(Boolean).at(-1) ?? key,
		size: 0,
	};
}
