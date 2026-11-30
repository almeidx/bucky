/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import { hasActiveObjectSelection, isObjectContextKeyboardFocus } from "../../commands/commands.js";
import { dialogSourceFromTab } from "../../state/dialogSources.js";
import {
	type AppTransientSurfaceState,
	hasOpenAppTransientSurfaceElement,
	isAppTransientSurfaceOpen,
	isTableKeyboardFocus,
	type KeyPress,
	resolvePreviewShortcut,
	resolveWindowShortcut,
} from "./AppInteractionEffects.js";

/** A key press as the window listener meets it: the workspace of the last render, and where the keyboard is. */
interface ShortcutOptions extends AppTransientSurfaceState {
	activeTab?: BrowseTabState;
	event: KeyPress;
	keyboardRowIndex?: number;
	objectContextHasKeyboardFocus: boolean;
	selectedRows: readonly ObjectRow[];
	tableHasKeyboardFocus: boolean;
	transientSurfaceElementOpen: boolean;
	visibleRows: readonly ObjectRow[];
}

type ShortcutPlan = ReturnType<typeof resolveWindowShortcut>;
type PlanCase = [name: string, patch: Partial<ShortcutOptions>, expected: ShortcutPlan];

const objectRow: ObjectRow = {
	displayName: "manifest.json",
	id: "object:manifest.json",
	key: "manifest.json",
	type: "object",
};

const prefixRow: ObjectRow = {
	displayName: "configs",
	id: "prefix:configs/",
	key: "configs/",
	type: "prefix",
};

const keyboardRow: ObjectRow = {
	displayName: "README.md",
	id: "object:README.md",
	key: "README.md",
	type: "object",
};

function makeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		bucket: "example-backups",
		connectionId: "connection-1" as ConnectionId,
		filterText: "",
		id: "tab-1" as TabId,
		loaded: true,
		prefix: "",
		selectedKeys: [],
		...patch,
	};
}

function keyEvent(key: string, patch: Partial<KeyPress> = {}): KeyPress {
	return {
		altKey: false,
		ctrlKey: false,
		key,
		metaKey: false,
		shiftKey: false,
		target: document.createElement("div"),
		...patch,
	};
}

function resolveShortcutPlan(patch: Partial<ShortcutOptions> = {}): ShortcutPlan {
	const options: ShortcutOptions = {
		bucketContextMenuOpen: false,
		contextMenuOpen: false,
		diagnosticsOpen: false,
		dialogOpen: false,
		event: keyEvent("Escape"),
		objectContextHasKeyboardFocus: true,
		paletteOpen: false,
		previewOverlayOpen: false,
		selectedRows: [],
		tableHasKeyboardFocus: false,
		transientSurfaceElementOpen: false,
		visibleRows: [],
		...patch,
	};
	return resolveWindowShortcut({
		context: {
			tab: options.activeTab,
			importAvailable: false,
			loadedRowCount: options.visibleRows.length,
			rows: [...options.selectedRows],
			source: dialogSourceFromTab(options.activeTab),
			downloadPending: false,
			folderSizePrefixRequests: [],
		},
		event: options.event,
		keyboardRowIndex: options.keyboardRowIndex,
		objectScopeFocused: options.objectContextHasKeyboardFocus,
		tableHasKeyboardFocus: options.tableHasKeyboardFocus,
		transientSurfaceOpen: isAppTransientSurfaceOpen(options) || options.transientSurfaceElementOpen,
		visibleRows: options.visibleRows,
	});
}

const activeTab = makeTab();
const selectedTab = makeTab({ selectedKeys: [objectRow.key] });
const NO_TRANSIENT_SURFACES: AppTransientSurfaceState = {
	bucketContextMenuOpen: false,
	contextMenuOpen: false,
	diagnosticsOpen: false,
	dialogOpen: false,
	paletteOpen: false,
	previewOverlayOpen: false,
};

const ignored: ShortcutPlan = { commands: [], preventDefault: false };

function editable(tag: "input" | "textarea" = "input"): HTMLElement {
	return document.createElement(tag);
}

describe("window shortcut plan", () => {
	describe("accelerators", () => {
		it.each<PlanCase>([
			[
				"plain F5 with an active tab",
				{ activeTab, event: keyEvent("F5") },
				{ commands: [{ command: "refresh" }], preventDefault: true },
			],
			[
				"plain F5 without an active tab, where refreshing finds nothing to list",
				{ event: keyEvent("F5") },
				{ commands: [{ command: "refresh" }], preventDefault: true },
			],
			[
				"F5 from inside an editable control",
				{ activeTab, event: keyEvent("F5", { target: editable() }) },
				{ commands: [{ command: "refresh" }], preventDefault: true },
			],
			["alt-modified F5", { activeTab, event: keyEvent("F5", { altKey: true }) }, ignored],
			["ctrl-modified F5", { activeTab, event: keyEvent("F5", { ctrlKey: true }) }, ignored],
			["meta-modified F5", { activeTab, event: keyEvent("F5", { metaKey: true }) }, ignored],
			["shift-modified F5", { activeTab, event: keyEvent("F5", { shiftKey: true }) }, ignored],
		])("plans %s", (_name, patch, expected) => {
			expect(resolveShortcutPlan(patch)).toEqual(expected);
		});

		it.each<PlanCase>([
			[
				"ctrl+l path focus",
				{ activeTab, event: keyEvent("l", { ctrlKey: true }) },
				{ commands: [{ command: "focus-path" }], preventDefault: true },
			],
			[
				"ctrl+shift-cased L path focus without a tab",
				{ event: keyEvent("L", { ctrlKey: true }) },
				{ commands: [{ command: "focus-path" }], preventDefault: true },
			],
			[
				"meta+f filter focus",
				{ activeTab, event: keyEvent("f", { metaKey: true }) },
				{ commands: [{ command: "focus-filter" }], preventDefault: true },
			],
			[
				"ctrl+r refresh with an active tab",
				{ activeTab, event: keyEvent("r", { ctrlKey: true }) },
				{ commands: [{ command: "refresh" }], preventDefault: true },
			],
			[
				"ctrl+r refresh without an active tab, where refreshing finds nothing to list",
				{ event: keyEvent("r", { ctrlKey: true }) },
				{ commands: [{ command: "refresh" }], preventDefault: true },
			],
			[
				"ctrl+w tab close",
				{ event: keyEvent("w", { ctrlKey: true }) },
				{ commands: [{ command: "close-tab" }], preventDefault: true },
			],
			[
				"ctrl+i inspector toggle",
				{ event: keyEvent("i", { ctrlKey: true }) },
				{ commands: [{ command: "toggle-inspector" }], preventDefault: true },
			],
			[
				"ctrl+d download",
				{ event: keyEvent("d", { ctrlKey: true }) },
				{ commands: [{ command: "download" }], preventDefault: true },
			],
			[
				"meta+u upload",
				{ event: keyEvent("u", { metaKey: true }) },
				{ commands: [{ command: "upload" }], preventDefault: true },
			],
			[
				"ctrl+c key copy",
				{ event: keyEvent("c", { ctrlKey: true }) },
				{ commands: [{ command: "copy-key" }], preventDefault: true },
			],
			[
				"ctrl+shift+c uri copy",
				{ event: keyEvent("c", { ctrlKey: true, shiftKey: true }) },
				{ commands: [{ command: "copy-uri" }], preventDefault: true },
			],
			[
				"ctrl+a select all",
				{ event: keyEvent("a", { ctrlKey: true }) },
				{ commands: [{ command: "select-all" }], preventDefault: true },
			],
			[
				"ctrl+shift+w tab close, Shift being ignored where no Shift variant of the key exists",
				{ event: keyEvent("W", { ctrlKey: true, shiftKey: true }) },
				{ commands: [{ command: "close-tab" }], preventDefault: true },
			],
			[
				"ctrl+alt+i inspector toggle, Alt being ignored",
				{ event: keyEvent("i", { altKey: true, ctrlKey: true }) },
				{ commands: [{ command: "toggle-inspector" }], preventDefault: true },
			],
			["unmapped ctrl+x", { event: keyEvent("x", { ctrlKey: true }) }, ignored],
		])("plans %s", (_name, patch, expected) => {
			expect(resolveShortcutPlan(patch)).toEqual(expected);
		});

		it.each(["d", "u", "c", "a"])("ignores ctrl+%s without object-context keyboard focus", (key) => {
			expect(
				resolveShortcutPlan({
					event: keyEvent(key, { ctrlKey: true }),
					objectContextHasKeyboardFocus: false,
				}),
			).toEqual(ignored);
		});
	});

	describe("object selection commands", () => {
		it.each<PlanCase>([
			[
				"Escape clears the selection",
				{ activeTab: selectedTab, event: keyEvent("Escape"), selectedRows: [objectRow] },
				{ commands: [{ command: "clear-selection" }], preventDefault: true },
			],
			[
				"Delete requests deletion",
				{ activeTab: selectedTab, event: keyEvent("Delete"), selectedRows: [objectRow] },
				{ commands: [{ command: "delete-selection" }], preventDefault: true },
			],
			[
				"F2 opens rename",
				{ activeTab: selectedTab, event: keyEvent("F2"), selectedRows: [objectRow] },
				{ commands: [{ command: "rename-selection" }], preventDefault: true },
			],
			[
				"F2 opens rename for a multi-row selection",
				{
					activeTab: selectedTab,
					event: keyEvent("F2"),
					selectedRows: [objectRow, { ...objectRow, id: "object:README.md", key: "README.md" }],
				},
				{ commands: [{ command: "rename-selection" }], preventDefault: true },
			],
			[
				"F2 opens rename for a prefix row",
				{ activeTab: selectedTab, event: keyEvent("F2"), selectedRows: [prefixRow] },
				{ commands: [{ command: "rename-selection" }], preventDefault: true },
			],
			[
				"Shift+Delete requests deletion like Delete",
				{ activeTab: selectedTab, event: keyEvent("Delete", { shiftKey: true }), selectedRows: [objectRow] },
				{ commands: [{ command: "delete-selection" }], preventDefault: true },
			],
			[
				"Escape still clears without object-context keyboard focus",
				{
					activeTab: selectedTab,
					event: keyEvent("Escape"),
					objectContextHasKeyboardFocus: false,
					selectedRows: [objectRow],
				},
				{ commands: [{ command: "clear-selection" }], preventDefault: true },
			],
			[
				"Delete is ignored without object-context keyboard focus",
				{
					activeTab: selectedTab,
					event: keyEvent("Delete"),
					objectContextHasKeyboardFocus: false,
					selectedRows: [objectRow],
				},
				ignored,
			],
			[
				"F2 is ignored without object-context keyboard focus",
				{
					activeTab: selectedTab,
					event: keyEvent("F2"),
					objectContextHasKeyboardFocus: false,
					selectedRows: [objectRow],
				},
				ignored,
			],
			[
				"Delete is ignored inside an editable control",
				{
					activeTab: selectedTab,
					event: keyEvent("Delete", { target: editable() }),
					selectedRows: [objectRow],
				},
				ignored,
			],
		])("plans that %s", (_name, patch, expected) => {
			expect(resolveShortcutPlan(patch)).toEqual(expected);
		});
	});

	describe("preview commands", () => {
		it.each<PlanCase>([
			[
				"previews the focused table row when the selected row is a prefix",
				{
					activeTab: makeTab({ selectedKeys: [prefixRow.key] }),
					event: keyEvent(" "),
					keyboardRowIndex: 1,
					selectedRows: [prefixRow],
					tableHasKeyboardFocus: true,
					visibleRows: [prefixRow, objectRow],
				},
				{
					commands: [{ command: "preview-object", rows: [objectRow] }],
					preventDefault: true,
				},
			],
			[
				"keeps preventDefault for Spacebar with an active selection but no previewable row",
				{
					activeTab: makeTab({ selectedKeys: [prefixRow.key] }),
					event: keyEvent("Spacebar"),
					selectedRows: [],
					tableHasKeyboardFocus: false,
					visibleRows: [],
				},
				{ commands: [], preventDefault: true },
			],
			[
				"ignores Space inside an editable control",
				{
					activeTab: selectedTab,
					event: keyEvent(" ", { target: editable() }),
					selectedRows: [objectRow],
					tableHasKeyboardFocus: true,
					visibleRows: [objectRow],
				},
				ignored,
			],
			[
				"ignores Space while the preview overlay is open",
				{
					activeTab: selectedTab,
					event: keyEvent(" "),
					previewOverlayOpen: true,
					selectedRows: [objectRow],
					tableHasKeyboardFocus: true,
					visibleRows: [objectRow],
				},
				ignored,
			],
		])("%s", (_name, patch, expected) => {
			expect(resolveShortcutPlan(patch)).toEqual(expected);
		});
	});

	describe("editable target guards", () => {
		it.each<PlanCase>([
			["ctrl+c", { event: keyEvent("c", { ctrlKey: true, target: editable() }) }, ignored],
			["ctrl+a", { event: keyEvent("a", { ctrlKey: true, target: editable() }) }, ignored],
			["ctrl+f", { event: keyEvent("f", { ctrlKey: true, target: editable() }) }, ignored],
			["ctrl+i", { event: keyEvent("i", { ctrlKey: true, target: editable() }) }, ignored],
			["ctrl+d", { event: keyEvent("d", { ctrlKey: true, target: editable() }) }, ignored],
			["ctrl+u", { event: keyEvent("u", { ctrlKey: true, target: editable() }) }, ignored],
			["ctrl+w", { event: keyEvent("w", { ctrlKey: true, target: editable() }) }, ignored],
			["Delete", { event: keyEvent("Delete", { target: editable() }) }, ignored],
			["F2", { event: keyEvent("F2", { target: editable() }) }, ignored],
			["ctrl+c in a textarea", { event: keyEvent("c", { ctrlKey: true, target: editable("textarea") }) }, ignored],
			[
				"ctrl+l, which still focuses the path input",
				{ event: keyEvent("l", { ctrlKey: true, target: editable() }) },
				{ commands: [{ command: "focus-path" }], preventDefault: true },
			],
		])("leaves %s alone in an editable control", (_name, patch, expected) => {
			expect(resolveShortcutPlan(patch)).toEqual(expected);
		});
	});

	describe("open surface guards", () => {
		it.each([
			["bucket context menu", { bucketContextMenuOpen: true }],
			["context menu", { contextMenuOpen: true }],
			["diagnostics sheet", { diagnosticsOpen: true }],
			["dialog", { dialogOpen: true }],
			["command palette", { paletteOpen: true }],
			["preview overlay", { previewOverlayOpen: true }],
			["transient surface element", { transientSurfaceElementOpen: true }],
		] as const)("blocks every workspace shortcut while the %s is open", (_surface, state) => {
			const events = [
				keyEvent("l", { ctrlKey: true }),
				keyEvent("f", { ctrlKey: true }),
				keyEvent("r", { ctrlKey: true }),
				keyEvent("w", { ctrlKey: true }),
				keyEvent("i", { ctrlKey: true }),
				keyEvent("d", { ctrlKey: true }),
				keyEvent("u", { ctrlKey: true }),
				keyEvent("c", { ctrlKey: true }),
				keyEvent("a", { ctrlKey: true }),
				keyEvent("Escape"),
				keyEvent("Delete"),
				keyEvent("F2"),
				keyEvent(" "),
			];

			for (const event of events) {
				expect(
					resolveShortcutPlan({
						activeTab: selectedTab,
						event,
						selectedRows: [objectRow],
						visibleRows: [objectRow],
						...state,
					}),
				).toEqual(ignored);
			}

			expect(
				resolveShortcutPlan({
					activeTab: selectedTab,
					event: keyEvent("F5"),
					selectedRows: [objectRow],
					visibleRows: [objectRow],
					...state,
				}),
			).toEqual({ commands: [], preventDefault: true });
		});
	});
});

describe("preview shortcut resolution", () => {
	it.each<[name: string, options: Parameters<typeof resolvePreviewShortcut>[0], expected: unknown]>([
		[
			"uses a selected previewable row before the keyboard row",
			{
				activeTab: makeTab({ selectedKeys: [objectRow.key] }),
				keyboardRowIndex: 1,
				selectedRows: [objectRow],
				tableHasKeyboardFocus: true,
				visibleRows: [prefixRow, keyboardRow],
			},
			{ preventDefault: true, row: objectRow },
		],
		[
			"falls back from a selected prefix to the focused table row",
			{
				activeTab: makeTab({ selectedKeys: [prefixRow.key] }),
				keyboardRowIndex: 1,
				selectedRows: [prefixRow],
				tableHasKeyboardFocus: true,
				visibleRows: [prefixRow, keyboardRow],
			},
			{ preventDefault: true, row: keyboardRow },
		],
		[
			"uses the first visible row when the table has focus and no keyboard index",
			{
				activeTab: makeTab(),
				selectedRows: [],
				tableHasKeyboardFocus: true,
				visibleRows: [objectRow, keyboardRow],
			},
			{ preventDefault: true, row: objectRow },
		],
		[
			"prevents default for table focus even when the resolved row is not previewable",
			{
				activeTab: makeTab(),
				selectedRows: [prefixRow],
				tableHasKeyboardFocus: true,
				visibleRows: [prefixRow],
			},
			{ preventDefault: true },
		],
		[
			"leaves Space alone when there is no selected row or table focus",
			{
				activeTab: makeTab(),
				keyboardRowIndex: 0,
				selectedRows: [],
				tableHasKeyboardFocus: false,
				visibleRows: [objectRow],
			},
			{ preventDefault: false },
		],
		[
			"prevents default for active selection even when no preview row resolves",
			{
				activeTab: makeTab({ selectedKeys: [prefixRow.key] }),
				selectedRows: [],
				tableHasKeyboardFocus: false,
				visibleRows: [],
			},
			{ preventDefault: true },
		],
	])("%s", (_name, options, expected) => {
		expect(resolvePreviewShortcut(options)).toEqual(expected);
	});
});

describe("app keyboard shortcut focus scopes", () => {
	it("identifies persisted active object selection", () => {
		expect(hasActiveObjectSelection()).toBe(false);
		expect(hasActiveObjectSelection(makeTab())).toBe(false);
		expect(hasActiveObjectSelection(makeTab({ selectedKeys: ["manifest.json"] }))).toBe(true);
		expect(hasActiveObjectSelection(makeTab({ selectedRowIds: ["object:manifest.json"] }))).toBe(true);
	});

	it("detects when keyboard focus is inside the object table", () => {
		const table = document.createElement("div");
		const child = document.createElement("button");
		const outside = document.createElement("button");
		table.append(child);

		expect(isTableKeyboardFocus(child, table)).toBe(true);
		expect(isTableKeyboardFocus(outside, table)).toBe(false);
		expect(isTableKeyboardFocus(null, table)).toBe(false);
		expect(isTableKeyboardFocus(child, null)).toBe(false);
	});

	it("scopes object actions to the browser and inspector surfaces", () => {
		const browser = document.createElement("section");
		const inspector = document.createElement("aside");
		const browserButton = document.createElement("button");
		const inspectorButton = document.createElement("button");
		const sidebarButton = document.createElement("button");
		const menuItem = document.createElement("div");
		browser.dataset.objectShortcutScope = "";
		inspector.dataset.objectShortcutScope = "";
		browser.append(browserButton);
		inspector.append(inspectorButton);

		expect(isObjectContextKeyboardFocus(browserButton)).toBe(true);
		expect(isObjectContextKeyboardFocus(inspectorButton)).toBe(true);
		expect(isObjectContextKeyboardFocus(sidebarButton)).toBe(false);
		expect(isObjectContextKeyboardFocus(menuItem)).toBe(false);
		expect(isObjectContextKeyboardFocus(null)).toBe(false);
	});
});

describe("app transient surface elements", () => {
	afterEach(() => document.body.replaceChildren());

	it.each(["alert-dialog-content", "context-menu-content", "dialog-content", "dropdown-menu-content", "sheet-content"])(
		"recognizes an open %s element",
		(slot) => {
			const surface = document.createElement("div");
			surface.dataset.slot = slot;
			surface.dataset.open = "";
			document.body.append(surface);

			expect(hasOpenAppTransientSurfaceElement(document)).toBe(true);
		},
	);

	it("treats a closed surface element and an all-false state as inactive", () => {
		const closedDialog = document.createElement("div");
		closedDialog.dataset.slot = "dialog-content";
		closedDialog.dataset.closed = "";
		document.body.append(closedDialog);

		expect(hasOpenAppTransientSurfaceElement(document)).toBe(false);
		expect(isAppTransientSurfaceOpen(NO_TRANSIENT_SURFACES)).toBe(false);
	});
});
