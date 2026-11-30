import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../../shared/types.js";
import {
	clampedVisibleRowIndex,
	isKeyboardContextMenuKey,
	isKeyboardNavigationKey,
	keyboardFocusRow,
	keyboardRowIndex,
	objectSelectionContextMenuKeyboardPlan,
	objectSelectionKeyboardPlan,
	type ObjectSelectionKeyboardPlanOptions,
	objectSelectionNavigationKeyboardPlan,
	objectSelectionRowOpenKeyboardPlan,
	pointerSelectionPlan,
	selectionPatchForRowIds,
	tabHasSelection,
} from "./objectSelectionPlan.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const rows: ObjectRow[] = [
	row("prefix:configs/", "prefix", "configs/"),
	row("object:manifest.json", "object", "manifest.json"),
	row("object:README.md", "object", "README.md"),
];

const tab: BrowseTabState = {
	id: tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "",
	filterText: "",
	selectedKeys: [],
	selectedRowIds: [],
	loaded: true,
};

describe("objectSelectionHelpers", () => {
	it("builds stable selection patches from row ids", () => {
		expect(
			selectionPatchForRowIds(rows, ["object:manifest.json", "object:manifest.json", "missing", "prefix:configs/"]),
		).toEqual({
			selectedKeys: ["manifest.json", "configs/"],
			selectedRowIds: ["object:manifest.json", "prefix:configs/"],
		});
	});

	it("replaces pointer range selection from a stable row anchor", () => {
		expect(
			pointerSelectionPlan({
				currentRowIds: ["prefix:configs/"],
				index: 2,
				row: rows[2]!,
				selectionAnchorRowId: "object:manifest.json",
				shiftKey: true,
				toggleKey: false,
				visibleRows: rows,
			}),
		).toEqual({
			rowIds: ["object:manifest.json", "object:README.md"],
			selectionAnchorRowId: "object:manifest.json",
		});
	});

	it("toggles pointer selections and replaces ordinary clicks", () => {
		expect(
			pointerSelectionPlan({
				currentRowIds: ["object:manifest.json"],
				index: 1,
				row: rows[1]!,
				shiftKey: false,
				toggleKey: true,
				visibleRows: rows,
			}),
		).toEqual({ rowIds: [], selectionAnchorRowId: "object:manifest.json" });
		expect(
			pointerSelectionPlan({
				currentRowIds: ["object:manifest.json"],
				index: 2,
				row: rows[2]!,
				shiftKey: false,
				toggleKey: false,
				visibleRows: rows,
			}),
		).toEqual({
			rowIds: ["object:README.md"],
			selectionAnchorRowId: "object:README.md",
		});
	});

	it("prefers focused row, then anchor, then restored selection for keyboard focus", () => {
		const selectedTab = {
			...tab,
			selectedKeys: ["README.md"],
			selectedRowIds: ["object:README.md"],
		};

		expect(
			keyboardRowIndex({
				focusedRowId: "object:manifest.json",
				rows,
				selectionAnchorRowId: "object:README.md",
				tab: selectedTab,
				visibleRows: rows,
			}),
		).toBe(1);
		expect(
			keyboardRowIndex({
				rows,
				selectionAnchorRowId: "object:manifest.json",
				tab: selectedTab,
				visibleRows: rows,
			}),
		).toBe(1);
		expect(
			keyboardRowIndex({
				rows,
				tab: selectedTab,
				visibleRows: rows,
			}),
		).toBe(2);
	});

	it("clamps keyboard indexes and returns focused rows", () => {
		expect(clampedVisibleRowIndex(-1, rows)).toBe(0);
		expect(clampedVisibleRowIndex(99, rows)).toBe(2);
		expect(
			keyboardFocusRow({
				focusedRowId: "object:README.md",
				rows,
				tab,
				visibleRows: rows,
			}),
		).toEqual(rows[2]);
	});

	it("detects tab selection from legacy and row-id fields", () => {
		expect(tabHasSelection(tab)).toBe(false);
		expect(tabHasSelection({ ...tab, selectedKeys: ["manifest.json"] })).toBe(true);
		expect(tabHasSelection({ ...tab, selectedRowIds: ["object:manifest.json"] })).toBe(true);
	});
});

function row(id: string, type: ObjectRow["type"], key: string): ObjectRow {
	return {
		id,
		type,
		key,
		displayName: key,
	};
}

const keyboardPlanRows: ObjectRow[] = [
	keyboardPlanRow("prefix:configs/", "prefix", "configs/"),
	keyboardPlanRow("object:manifest.json", "object", "manifest.json"),
	keyboardPlanRow("object:README.md", "object", "README.md"),
];

const keyboardPlanTab: BrowseTabState = {
	id: "tab-1" as TabId,
	connectionId: "connection-1" as ConnectionId,
	bucket: "example-backups",
	prefix: "",
	filterText: "",
	selectedKeys: [],
	selectedRowIds: [],
	loaded: true,
};

const noopPlan = { kind: "noop", preventDefault: false, stopPropagation: false };

describe("objectSelectionKeyboardPlan", () => {
	it("ignores handled keys while the preview overlay is open", () => {
		for (const key of ["Escape", "ContextMenu", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Enter"]) {
			expect(
				objectSelectionKeyboardPlan(
					keyboardPlanOptions({
						key,
						previewOverlayOpen: true,
					}),
				),
			).toEqual(noopPlan);
		}
	});

	it("plans Escape selection cleanup without requiring an active tab", () => {
		expect(
			objectSelectionKeyboardPlan(
				keyboardPlanOptions({
					activeTab: undefined,
					key: "Escape",
				}),
			),
		).toEqual({ kind: "clear-selection", preventDefault: true, stopPropagation: true });
	});

	it("returns noop for keys outside the dispatcher", () => {
		expect(objectSelectionKeyboardPlan(keyboardPlanOptions({ key: "F10" }))).toEqual(noopPlan);
	});

	it.each([
		{ name: "context-menu", key: "ContextMenu", plan: objectSelectionContextMenuKeyboardPlan },
		{ name: "navigation", key: "ArrowDown", plan: objectSelectionNavigationKeyboardPlan },
		{ name: "row-open", key: "Enter", plan: objectSelectionRowOpenKeyboardPlan },
	])("ignores $name keys without an active tab or visible rows", ({ key, plan }) => {
		expect(plan(keyboardPlanOptions({ activeTab: undefined, key }))).toEqual(noopPlan);
		expect(plan(keyboardPlanOptions({ key, visibleRows: [] }))).toEqual(noopPlan);
	});
});

describe("objectSelectionContextMenuKeyboardPlan", () => {
	it("identifies keyboard context-menu keys", () => {
		expect(isKeyboardContextMenuKey("ContextMenu", false)).toBe(true);
		expect(isKeyboardContextMenuKey("F10", true)).toBe(true);
		expect(isKeyboardContextMenuKey("F10", false)).toBe(false);
	});

	it("opens the context menu at keyboard focus or the first row", () => {
		expect(
			objectSelectionContextMenuKeyboardPlan(
				keyboardPlanOptions({ key: "ContextMenu", focusedRowId: "object:manifest.json" }),
			),
		).toMatchObject({
			kind: "open-context-menu",
			index: 1,
			preventDefault: true,
			row: keyboardPlanRows[1],
			stopPropagation: false,
		});
		expect(objectSelectionContextMenuKeyboardPlan(keyboardPlanOptions({ key: "F10", shiftKey: true }))).toMatchObject({
			kind: "open-context-menu",
			index: 0,
			row: keyboardPlanRows[0],
		});
	});
});

describe("objectSelectionRowOpenKeyboardPlan", () => {
	it("opens the keyboard-focused row with Enter", () => {
		expect(
			objectSelectionRowOpenKeyboardPlan(
				keyboardPlanOptions({ key: "Enter", selectionAnchorRowId: keyboardPlanRows[1]!.id }),
			),
		).toMatchObject({
			kind: "open-row",
			preventDefault: true,
			row: keyboardPlanRows[1],
			stopPropagation: false,
		});
	});
});

describe("objectSelectionNavigationKeyboardPlan", () => {
	it("identifies keyboard navigation keys", () => {
		for (const key of ["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp"]) {
			expect(isKeyboardNavigationKey(key)).toBe(true);
		}
		expect(isKeyboardNavigationKey("Enter")).toBe(false);
		expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "Enter" }))).toEqual(noopPlan);
	});

	it("moves from the initial first-row anchor and clamps reverse movement", () => {
		expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "ArrowDown" }))).toMatchObject({
			focusedRow: keyboardPlanRows[1],
			kind: "select-rows",
			selectionAnchorRowId: keyboardPlanRows[1]!.id,
			selectedRows: [keyboardPlanRows[1]],
		});
		expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "ArrowUp" }))).toMatchObject({
			focusedRow: keyboardPlanRows[0],
			kind: "select-rows",
			selectionAnchorRowId: keyboardPlanRows[0]!.id,
			selectedRows: [keyboardPlanRows[0]],
		});
	});

	it("extends keyboard range selection from an existing anchor", () => {
		expect(
			objectSelectionNavigationKeyboardPlan(
				keyboardPlanOptions({
					focusedRowId: "object:manifest.json",
					key: "ArrowDown",
					selectionAnchorRowId: keyboardPlanRows[0]!.id,
					shiftKey: true,
				}),
			),
		).toMatchObject({
			focusedRow: keyboardPlanRows[2],
			kind: "select-rows",
			selectionAnchorRowId: keyboardPlanRows[0]!.id,
			selectedRows: keyboardPlanRows,
		});
	});

	it("preserves the range anchor for shifted boundary and page jumps", () => {
		expect(
			objectSelectionNavigationKeyboardPlan(
				keyboardPlanOptions({
					focusedRowId: "object:manifest.json",
					key: "Home",
					selectionAnchorRowId: keyboardPlanRows[1]!.id,
					shiftKey: true,
				}),
			),
		).toMatchObject({
			focusedRow: keyboardPlanRows[0],
			selectionAnchorRowId: keyboardPlanRows[1]!.id,
			selectedRows: keyboardPlanRows.slice(0, 2),
		});
		expect(
			objectSelectionNavigationKeyboardPlan(
				keyboardPlanOptions({
					focusedRowId: "object:manifest.json",
					key: "PageDown",
					pageSize: 1,
					selectionAnchorRowId: keyboardPlanRows[1]!.id,
					shiftKey: true,
				}),
			),
		).toMatchObject({
			focusedRow: keyboardPlanRows[2],
			selectionAnchorRowId: keyboardPlanRows[1]!.id,
			selectedRows: keyboardPlanRows.slice(1),
		});
	});

	it.each([
		{ key: "Home", focusedRowId: "object:manifest.json", pageSize: 10, expectedIndex: 0 },
		{ key: "End", focusedRowId: "object:manifest.json", pageSize: 10, expectedIndex: 2 },
		{ key: "PageDown", focusedRowId: keyboardPlanRows[0]!.id, pageSize: 2, expectedIndex: 2 },
		{ key: "PageUp", focusedRowId: keyboardPlanRows[2]!.id, pageSize: 2, expectedIndex: 0 },
	])("moves the keyboard focus to row $expectedIndex with $key", ({ key, focusedRowId, pageSize, expectedIndex }) => {
		expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ focusedRowId, key, pageSize }))).toMatchObject({
			focusedRow: keyboardPlanRows[expectedIndex],
			selectionAnchorRowId: keyboardPlanRows[expectedIndex]!.id,
			selectedRows: [keyboardPlanRows[expectedIndex]],
		});
	});

	it("pages from the initial first-row anchor", () => {
		expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "PageDown", pageSize: 2 }))).toMatchObject({
			focusedRow: keyboardPlanRows[2],
			selectedRows: [keyboardPlanRows[2]],
		});
		expect(objectSelectionNavigationKeyboardPlan(keyboardPlanOptions({ key: "PageUp", pageSize: 2 }))).toMatchObject({
			focusedRow: keyboardPlanRows[0],
			selectedRows: [keyboardPlanRows[0]],
		});
	});

	it("does not let persisted selection bypass the shared navigation row anchor", () => {
		const reorderedRows = [keyboardPlanRows[2]!, keyboardPlanRows[1]!, keyboardPlanRows[0]!];

		expect(
			objectSelectionNavigationKeyboardPlan(
				keyboardPlanOptions({
					activeTab: {
						...keyboardPlanOptions().activeTab!,
						selectedKeys: ["manifest.json"],
						selectedRowIds: ["object:manifest.json"],
					},
					key: "ArrowDown",
					visibleRows: reorderedRows,
				}),
			),
		).toMatchObject({
			focusedRow: keyboardPlanRows[1],
			selectionAnchorRowId: keyboardPlanRows[1]!.id,
			selectedRows: [keyboardPlanRows[1]],
		});
	});

	it("uses the current row as the range anchor when no anchor is valid", () => {
		expect(
			objectSelectionNavigationKeyboardPlan(
				keyboardPlanOptions({
					focusedRowId: "object:manifest.json",
					key: "ArrowDown",
					selectionAnchorRowId: "object:hidden.json",
					shiftKey: true,
				}),
			),
		).toMatchObject({
			focusedRow: keyboardPlanRows[2],
			kind: "select-rows",
			selectionAnchorRowId: keyboardPlanRows[1]!.id,
			selectedRows: keyboardPlanRows.slice(1),
		});
	});
});

function keyboardPlanOptions(
	overrides: Partial<ObjectSelectionKeyboardPlanOptions> = {},
): ObjectSelectionKeyboardPlanOptions {
	return {
		activeTab: keyboardPlanTab,
		key: "ArrowDown",
		pageSize: 10,
		previewOverlayOpen: false,
		rows: keyboardPlanRows,
		shiftKey: false,
		visibleRows: keyboardPlanRows,
		...overrides,
	};
}

function keyboardPlanRow(id: string, type: ObjectRow["type"], key: string): ObjectRow {
	return {
		displayName: key,
		id,
		key,
		type,
	};
}
