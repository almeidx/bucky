/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState, HeadObjectDetails, ObjectRow, PreviewResult } from "../../../../../shared/types.js";
import { objectTableRef } from "../../../app/focusTargets.js";
import { contextMenuStore, showContextMenu } from "../../../state/contextMenuStore.js";
import { clearFilterDraft, setFilterDraft } from "../../../state/filterDraftStore.js";
import { objectDetailsStore, setInspector, setPreview } from "../../../state/objectDetailsStore.js";
import {
	getFocusedRowId,
	getSelectionAnchorRowId,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "../../../state/objectListFocusStore.js";
import { getObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import { getVisibleObjectRows } from "../shell/useBrowserViewModel.js";
import {
	clearSelectedRows,
	currentKeyboardRowIndex,
	handleTableKeyDown,
	openRowContextMenu,
	selectAllLoaded,
	selectRow,
} from "./objectSelection.js";

const listing = [objectRow("a"), prefixRow(), objectRow("b")];
const source = { tabId, connectionId, bucket: "example-backups", prefix: "reports/" };
const seededInspector = { key: "reports/seeded.txt" } as HeadObjectDetails;
const seededPreview: PreviewResult = { kind: "error", title: "seeded", bytesFetched: 0, message: "seeded" };

afterEach(async () => {
	// Let detail loads started by a selection settle before the session resets.
	await new Promise((resolve) => setTimeout(resolve, 0));
	objectTableRef.current = null;
	document.body.replaceChildren();
});

describe("selection persistence", () => {
	it("persists selected row ids and loads the inspector for single object selections", async () => {
		const { api } = setup();
		seedDetails();

		await selectRow(objectRow("a"), 0, modifiers());

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({ selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] }),
		);
		expect(getRendererActiveTab()).toMatchObject({
			selectedKeys: ["reports/a.txt"],
			selectedRowIds: [objectRow("a").id],
		});
		expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", "reports/a.txt", false);
		await vi.waitFor(() => expect(objectDetailsStore.state.inspector).toBeDefined());
		expect(objectDetailsStore.state.preview).toBe(seededPreview);
	});

	it("clears inspector and preview for prefix or multi-row selections", async () => {
		const { api } = setup();

		seedDetails();
		await selectRow(prefixRow(), 1, modifiers());

		expect(objectDetailsStore.state.inspector).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();

		seedDetails();
		await selectRow(objectRow("b"), 2, modifiers({ ctrlKey: true }));

		expect(api.updateTab).toHaveBeenLastCalledWith(
			expect.objectContaining({ selectedRowIds: [prefixRow().id, objectRow("b").id] }),
		);

		expect(objectDetailsStore.state.inspector).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(api.headObject).not.toHaveBeenCalled();
	});

	it("does not mutate detail state when selection persistence fails", async () => {
		const { api } = setup({ api: rejectedUpdateTab() });
		seedDetails();

		await selectRow(objectRow("a"), 0, modifiers());

		expect(getObjectPage().status).toBe("Selection update failed: disk full");
		expect(api.headObject).not.toHaveBeenCalled();
		expectSeededDetails();
	});

	it("builds a later selection on one that is still being persisted", async () => {
		const { api } = setup();

		const first = selectRow(objectRow("a"), 0, modifiers());
		const second = selectRow(objectRow("b"), 2, modifiers({ ctrlKey: true }));
		await Promise.all([first, second]);

		expect(api.updateTab).toHaveBeenLastCalledWith(
			expect.objectContaining({ selectedRowIds: [objectRow("a").id, objectRow("b").id] }),
		);
		expect(api.headObject).not.toHaveBeenCalled();
	});
});

describe("clearSelectedRows", () => {
	it("clears persisted selection, focus, context menus, inspector, and preview", async () => {
		const { api } = setup({ tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] } });
		seedFocusAndMenu();
		seedDetails();

		await clearSelectedRows();

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ selectedKeys: [], selectedRowIds: [] }));
		expect(getSelectionAnchorRowId()).toBeUndefined();
		expect(getFocusedRowId()).toBeUndefined();
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
		expect(objectDetailsStore.state.inspector).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();
	});

	it("clears focused-only selection state without persisting an empty selection", async () => {
		const { api } = setup();
		seedFocusAndMenu();
		seedDetails();

		await clearSelectedRows();

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(getSelectionAnchorRowId()).toBeUndefined();
		expect(getFocusedRowId()).toBeUndefined();
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
		expect(objectDetailsStore.state.inspector).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();
	});

	it("keeps focus and detail state when selection clear persistence fails", async () => {
		setup({
			api: rejectedUpdateTab(),
			tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] },
		});
		seedFocusAndMenu();
		seedDetails();

		await clearSelectedRows();

		expect(getObjectPage().status).toBe("Selection clear failed: disk full");
		expect(getSelectionAnchorRowId()).toBe(objectRow("a").id);
		expect(getFocusedRowId()).toBe(objectRow("a").id);
		expect(contextMenuStore.state.contextMenu).toBeDefined();
		expectSeededDetails();
	});
});

describe("pointer selection", () => {
	it("selects pointer rows with focus and anchor updates", async () => {
		const { api } = setup();

		await selectRow(objectRow("b"), 2, modifiers());

		expect(getFocusedRowId()).toBe(objectRow("b").id);
		expect(getSelectionAnchorRowId()).toBe(objectRow("b").id);
		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({ selectedKeys: ["reports/b.txt"], selectedRowIds: [objectRow("b").id] }),
		);
	});

	it("keeps the existing anchor for shifted pointer selections", async () => {
		const { api } = setup();
		setSelectionAnchorRowId(objectRow("a").id);

		await selectRow(objectRow("b"), 2, modifiers({ shiftKey: true }));

		expect(getFocusedRowId()).toBe(objectRow("b").id);
		expect(getSelectionAnchorRowId()).toBe(objectRow("a").id);
		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				selectedKeys: ["reports/a.txt", "reports/", "reports/b.txt"],
				selectedRowIds: [objectRow("a").id, prefixRow().id, objectRow("b").id],
			}),
		);
	});

	it.each([{ ctrlKey: true }, { metaKey: true }])("toggles a row out of the selection with %o", async (toggle) => {
		const { api } = setup({
			tab: {
				selectedKeys: ["reports/a.txt", "reports/b.txt"],
				selectedRowIds: [objectRow("a").id, objectRow("b").id],
			},
		});

		await selectRow(objectRow("b"), 2, modifiers(toggle));

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({ selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] }),
		);
	});

	it("keeps pre-persistence focus and anchor updates when pointer selection persistence fails", async () => {
		const { api } = setup({ api: rejectedUpdateTab() });
		seedDetails();

		await selectRow(objectRow("b"), 2, modifiers());

		expect(getFocusedRowId()).toBe(objectRow("b").id);
		expect(getSelectionAnchorRowId()).toBe(objectRow("b").id);
		expect(api.headObject).not.toHaveBeenCalled();
		expectSeededDetails();
	});

	it("selects all visible rows from the first row", async () => {
		const { api } = setup();

		await selectAllLoaded();

		expect(getSelectionAnchorRowId()).toBe(objectRow("a").id);
		expect(getFocusedRowId()).toBe(objectRow("a").id);
		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({
				selectedKeys: ["reports/a.txt", "reports/", "reports/b.txt"],
				selectedRowIds: [objectRow("a").id, prefixRow().id, objectRow("b").id],
			}),
		);
	});

	it.each([
		{
			name: "pointer rows without an active tab",
			options: { tab: null },
			run: () => selectRow(objectRow("a"), 0, modifiers()),
		},
		{
			name: "select-all when no rows are visible",
			options: { tab: { filterText: "no-such-row" } },
			run: () => selectAllLoaded(),
		},
	])("does not focus or persist $name", async ({ options, run }) => {
		const { api } = setup(options);

		await run();

		expect(getFocusedRowId()).toBeUndefined();
		expect(getSelectionAnchorRowId()).toBeUndefined();
		expect(api.updateTab).not.toHaveBeenCalled();
	});
});

describe("selection context menu", () => {
	it("opens selected-row context menus with the visible selected row snapshot", async () => {
		const { api } = setup({
			tab: {
				filterText: "txt",
				selectedKeys: ["reports/a.txt", "reports/b.txt"],
				selectedRowIds: [objectRow("a").id, objectRow("b").id],
				sort: { column: "name", direction: "desc", complete: true },
			},
		});
		expect(getVisibleObjectRows()).toEqual([objectRow("b"), objectRow("a")]);

		await openRowContextMenu(objectRow("a"), pointerAt(120, 240));

		expect(getFocusedRowId()).toBe(objectRow("a").id);
		expect(getSelectionAnchorRowId()).toBe(objectRow("a").id);
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(contextMenuStore.state.contextMenu).toEqual({
			x: 120,
			y: 240,
			source,
			triggerId: objectRow("a").id,
			rows: [objectRow("b"), objectRow("a")],
		});
	});

	it("selects unselected rows before opening a single-row context menu", async () => {
		const { api } = setup({ tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] } });

		await openRowContextMenu(objectRow("b"), pointerAt(64, 96));

		expect(getFocusedRowId()).toBe(objectRow("b").id);
		expect(getSelectionAnchorRowId()).toBe(objectRow("b").id);
		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({ selectedKeys: ["reports/b.txt"], selectedRowIds: [objectRow("b").id] }),
		);
		expect(contextMenuStore.state.contextMenu).toMatchObject({ x: 64, y: 96, rows: [objectRow("b")] });
	});

	it("does not open context menus when selection persistence fails", async () => {
		const { api } = setup({ api: rejectedUpdateTab() });

		await openRowContextMenu(objectRow("b"), pointerAt(64, 96));

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ selectedRowIds: [objectRow("b").id] }));
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
	});

	it("does not mutate focus or selection without an active tab", async () => {
		const { api } = setup({ tab: null });

		await openRowContextMenu(objectRow("a"), pointerAt(24, 24));

		expect(getFocusedRowId()).toBeUndefined();
		expect(getSelectionAnchorRowId()).toBeUndefined();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
	});

	it("selects rows but does not open menus when the active tab has no object source", async () => {
		const { api } = setup({ tab: { bucket: undefined, connectionId: undefined } });

		await openRowContextMenu(objectRow("a"), pointerAt(24, 24));

		expect(getFocusedRowId()).toBe(objectRow("a").id);
		expect(getSelectionAnchorRowId()).toBe(objectRow("a").id);
		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ selectedRowIds: [objectRow("a").id] }));
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
	});

	it("prevents row context-menu events and applies zero-coordinate fallbacks", async () => {
		setup({ tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] } });
		const event = {
			clientX: 0,
			clientY: 0,
			preventDefault: vi.fn<() => void>(),
			stopPropagation: vi.fn<() => void>(),
		};

		await openRowContextMenu(objectRow("a"), event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(event.stopPropagation).toHaveBeenCalledOnce();
		expect(contextMenuStore.state.contextMenu).toMatchObject({
			x: 24,
			y: 24,
			rows: [objectRow("a")],
			triggerId: objectRow("a").id,
		});
	});
});

describe("handleTableKeyDown", () => {
	it.each(["a", "Tab", "ArrowLeft", "F10"])("ignores %s without measuring the table or acting", async (key) => {
		const { api } = setup({ tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] } });
		setFocusedRowId(objectRow("a").id);
		const measureRows = vi.spyOn(mountTable({ clientHeight: 340, rowHeight: 40, sortHeight: 50 }), "querySelectorAll");
		const event = keyEvent({ key });

		await handleTableKeyDown(event);

		expect(measureRows).not.toHaveBeenCalled();
		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(event.stopPropagation).not.toHaveBeenCalled();
		expect(getFocusedRowId()).toBe(objectRow("a").id);
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(api.headObject).not.toHaveBeenCalled();
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
	});

	it("ignores table keys while a preview is open", async () => {
		const { api } = setup({ tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] } });
		setFocusedRowId(objectRow("a").id);
		setPreview(seededPreview);
		const event = keyEvent({ key: "Escape" });

		await handleTableKeyDown(event);

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(event.stopPropagation).not.toHaveBeenCalled();
		expect(getFocusedRowId()).toBe(objectRow("a").id);
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("reads the current visible rows and focus for each keyboard action", async () => {
		const { api } = setup({ tab: { filterText: "b.txt" } });
		setFocusedRowId(objectRow("b").id);

		await handleTableKeyDown(keyEvent({ key: "Enter" }));

		expect(api.headObject).toHaveBeenLastCalledWith(connectionId, "example-backups", "reports/b.txt", false);
		expect(api.preview).toHaveBeenCalledOnce();

		setPreview(undefined);
		const refreshedRow = { ...objectRow("a"), size: 123 };
		const refreshed = setup({ rows: [refreshedRow], tab: { prefix: "archive/" } });
		setFocusedRowId(refreshedRow.id);

		await handleTableKeyDown(keyEvent({ key: "Enter" }));

		expect(refreshed.api.headObject).toHaveBeenLastCalledWith(connectionId, "example-backups", "reports/a.txt", false);
		expect(refreshed.api.preview).toHaveBeenCalledOnce();
	});

	it("selects the current draft-filtered rows before a render updates the handler", async () => {
		const { api } = setup({
			rows: [fileRow("beta.txt"), fileRow("gamma.json"), fileRow("alpha.txt")],
			tab: { filterText: "gamma", sort: { column: "name", direction: "asc", complete: true } },
		});
		expect(getVisibleObjectRows()).toEqual([fileRow("gamma.json")]);

		setFilterDraft(tabId, "txt");
		await handleTableKeyDown(keyEvent({ key: "ArrowDown", shiftKey: true }));

		expect(getFocusedRowId()).toBe(fileRow("beta.txt").id);
		expect(getSelectionAnchorRowId()).toBe(fileRow("alpha.txt").id);
		expect(api.updateTab).toHaveBeenLastCalledWith(
			expect.objectContaining({ selectedRowIds: [fileRow("alpha.txt").id, fileRow("beta.txt").id] }),
		);

		clearFilterDraft();
		await handleTableKeyDown(keyEvent({ key: "ArrowDown", shiftKey: true }));

		expect(getFocusedRowId()).toBe(fileRow("gamma.json").id);
		expect(getSelectionAnchorRowId()).toBe(fileRow("gamma.json").id);
		expect(api.updateTab).toHaveBeenLastCalledWith(
			expect.objectContaining({ selectedRowIds: [fileRow("gamma.json").id] }),
		);
	});

	it("writes focus and applies selected rows for navigation keys", async () => {
		const { api } = setup();
		const event = keyEvent({ key: "ArrowDown" });

		await handleTableKeyDown(event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(event.stopPropagation).not.toHaveBeenCalled();
		expect(getFocusedRowId()).toBe(prefixRow().id);
		expect(getSelectionAnchorRowId()).toBe(prefixRow().id);
		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ selectedRowIds: [prefixRow().id] }));
	});

	it("measures row capacity only for page movement", async () => {
		const { api } = setup();
		const measureRows = vi.spyOn(mountTable({ clientHeight: 340, rowHeight: 40, sortHeight: 50 }), "querySelectorAll");

		for (const key of ["ArrowDown", "ArrowUp", "Home", "End", "Escape"]) {
			await handleTableKeyDown(keyEvent({ key }));
		}
		expect(measureRows).not.toHaveBeenCalled();

		await handleTableKeyDown(keyEvent({ key: "PageDown" }));
		await handleTableKeyDown(keyEvent({ key: "PageUp" }));
		expect(measureRows).toHaveBeenCalledTimes(2);

		await handleTableKeyDown(keyEvent({ key: "Enter" }));
		expect(api.preview).toHaveBeenCalledOnce();
		expect(measureRows).toHaveBeenCalledTimes(2);
	});

	it("derives page movement from the visible data-row capacity", async () => {
		const rows = Array.from({ length: 12 }, (_value, index) => fileRow(`row-${String(index).padStart(2, "0")}.txt`));
		setup({ rows });
		setFocusedRowId(rows[0]!.id);
		mountTable({ clientHeight: 340, rowHeight: 40, sortHeight: 50 });

		await handleTableKeyDown(keyEvent({ key: "PageDown" }));

		expect(getFocusedRowId()).toBe(rows[7]!.id);

		objectTableRef.current = null;
		setFocusedRowId(rows[0]!.id);
		await handleTableKeyDown(keyEvent({ key: "PageDown" }));

		expect(getFocusedRowId()).toBe(rows[10]!.id);
	});

	it("applies event disposition and opens context menus from table bounds", async () => {
		setup();
		mountTable({ left: 100, top: 200 });
		const event = keyEvent({ key: "ContextMenu" });

		await handleTableKeyDown(event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(event.stopPropagation).not.toHaveBeenCalled();
		expect(contextMenuStore.state.contextMenu).toEqual({ x: 124, y: 248, source, rows: [objectRow("a")] });
	});

	it("uses keyboard context-menu fallback coordinates without table bounds", async () => {
		setup();

		await handleTableKeyDown(keyEvent({ key: "ContextMenu" }));

		expect(contextMenuStore.state.contextMenu).toMatchObject({ x: 24, y: 48, rows: [objectRow("a")] });
	});

	it("dispatches keyboard context menus through the active row trigger", async () => {
		const { api } = setup();
		mountTable({ left: 100, top: 200 });
		const rowElement = document.createElement("tr");
		const received = vi.fn<(event: MouseEvent) => void>();
		rowElement.id = objectRowElementId(objectRow("a").id);
		rowElement.addEventListener("contextmenu", received);
		document.body.append(rowElement);

		await handleTableKeyDown(keyEvent({ key: "F10", shiftKey: true }));

		expect(received).toHaveBeenCalledOnce();
		expect(received.mock.lastCall?.[0]).toMatchObject({
			bubbles: true,
			cancelable: true,
			clientX: 124,
			clientY: 248,
		});
		expect(contextMenuStore.state.contextMenu).toBeUndefined();
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("stops propagation for Escape and clears the selection", async () => {
		const { api } = setup({ tab: { selectedKeys: ["reports/a.txt"], selectedRowIds: [objectRow("a").id] } });
		setFocusedRowId(objectRow("a").id);
		const event = keyEvent({ key: "Escape" });

		await handleTableKeyDown(event);

		expect(event.preventDefault).toHaveBeenCalledOnce();
		expect(event.stopPropagation).toHaveBeenCalledOnce();
		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ selectedKeys: [], selectedRowIds: [] }));
		expect(getFocusedRowId()).toBeUndefined();
	});
});

describe("currentKeyboardRowIndex", () => {
	it("resolves the focused row within the visible rows", () => {
		setup();
		setFocusedRowId(objectRow("b").id);

		expect(currentKeyboardRowIndex(getRendererActiveTab()!)).toBe(2);
	});
});

/** Shows a tab on `reports/` with `rows` listed; `tab: null` leaves the app without an active tab. */
function setup(options: { api?: Partial<BuckyApi>; rows?: ObjectRow[]; tab?: Partial<BrowseTabState> | null } = {}) {
	const state = makeState({ prefix: "reports/", selectedRowIds: [], loaded: true, ...options.tab });
	const snapshot = makeSnapshot(options.tab === null ? { ...state, tabs: [] } : state);
	setRendererSnapshot(snapshot);
	setObjectPage({
		rows: options.rows ?? listing,
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	});
	return { api: installMockApi(snapshot, options.api) };
}

function rejectedUpdateTab(): Partial<BuckyApi> {
	return {
		updateTab: vi.fn<BuckyApi["updateTab"]>(async () => {
			throw new Error("disk full");
		}),
	};
}

function seedDetails(): void {
	setInspector(seededInspector);
	setPreview(seededPreview);
}

function expectSeededDetails(): void {
	expect(objectDetailsStore.state.inspector).toBe(seededInspector);
	expect(objectDetailsStore.state.preview).toBe(seededPreview);
}

function seedFocusAndMenu(): void {
	setFocusedRowId(objectRow("a").id);
	setSelectionAnchorRowId(objectRow("a").id);
	showContextMenu({ x: 1, y: 1, source, rows: [objectRow("a")] });
}

function pointerAt(clientX: number, clientY: number): Parameters<typeof openRowContextMenu>[1] {
	return { clientX, clientY, preventDefault: () => {}, stopPropagation: () => {} };
}

function modifiers(overrides: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) {
	return { ctrlKey: false, metaKey: false, shiftKey: false, ...overrides };
}

function keyEvent({ key, shiftKey = false }: { key: string; shiftKey?: boolean }) {
	return {
		key,
		shiftKey,
		preventDefault: vi.fn<() => void>(),
		stopPropagation: vi.fn<() => void>(),
	};
}

/** Attaches an object table with a sort header and three measured rows as the focus target. */
function mountTable({
	clientHeight = 0,
	left = 0,
	rowHeight = 0,
	sortHeight = 0,
	top = 0,
}: {
	clientHeight?: number;
	left?: number;
	rowHeight?: number;
	sortHeight?: number;
	top?: number;
}): HTMLDivElement {
	const table = document.createElement("div");
	Object.defineProperty(table, "clientHeight", { value: clientHeight });
	table.getBoundingClientRect = () => ({ left, top }) as DOMRect;
	const sortSurface = document.createElement("div");
	sortSurface.getBoundingClientRect = () => ({ height: sortHeight }) as DOMRect;
	table.append(sortSurface);
	const grid = document.createElement("table");
	grid.className = "object-table-grid";
	const body = grid.createTBody();
	for (let index = 0; index < 3; index += 1) {
		const row = body.insertRow();
		row.dataset.index = String(index);
		row.getBoundingClientRect = () => ({ height: rowHeight }) as DOMRect;
	}
	table.append(grid);
	objectTableRef.current = table;
	return table;
}

function objectRow(name: "a" | "b"): ObjectRow {
	return {
		id: `object:reports/${name}.txt`,
		type: "object",
		key: `reports/${name}.txt`,
		displayName: `${name}.txt`,
		size: 1,
	};
}

function fileRow(name: string): ObjectRow {
	return { id: `object:${name}`, type: "object", key: name, displayName: name };
}

function prefixRow(): ObjectRow {
	return {
		id: "prefix:reports/",
		type: "prefix",
		key: "reports/",
		displayName: "reports/",
	};
}
