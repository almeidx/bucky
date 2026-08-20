/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  keyboardRow,
  keyEvent,
  makeTab,
  objectRow,
  prefixRow,
  resolveShortcutPlan,
  type ShortcutOptions,
  type ShortcutPlan,
} from "./appKeyboardShortcutCommandPlanTestHelpers.js";
import {
  createAppKeyboardShortcutCommandRunner,
  runAppKeyboardShortcutCommand,
} from "./appKeyboardShortcutCommandRunner.js";
import type {
  AppKeyboardShortcutCommand,
  CopySelectionKind,
} from "./appKeyboardShortcutCommandTypes.js";
import { createInputFocusActions } from "./appKeyboardShortcutFocusActions.js";
import { resolvePreviewShortcut } from "./appKeyboardShortcutPreviewResolution.js";
import {
  hasActiveObjectSelection,
  isObjectContextKeyboardFocus,
  isTableKeyboardFocus,
} from "./appKeyboardShortcutResolutionGuards.js";
import {
  hasOpenAppTransientSurfaceElement,
  isAppTransientSurfaceOpen,
  type AppTransientSurfaceState,
} from "./appKeyboardShortcutSurfaceGuards.js";

type PlanCase = [name: string, patch: Partial<ShortcutOptions>, expected: ShortcutPlan];
type RunnerActions = Parameters<typeof runAppKeyboardShortcutCommand>[1];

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

describe("app keyboard shortcut command plan", () => {
  describe("accelerators", () => {
    it.each<PlanCase>([
      [
        "plain F5 with an active tab",
        { activeTab, event: keyEvent("F5") },
        { commands: [{ command: "refresh-prefix", tab: activeTab }], preventDefault: true },
      ],
      [
        "plain F5 without an active tab",
        { event: keyEvent("F5") },
        { commands: [], preventDefault: true },
      ],
      [
        "F5 from inside an editable control",
        { activeTab, event: keyEvent("F5", { target: editable() }) },
        { commands: [{ command: "refresh-prefix", tab: activeTab }], preventDefault: true },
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
        { commands: [{ command: "focus-path-input" }], preventDefault: true },
      ],
      [
        "ctrl+shift-cased L path focus without a tab",
        { event: keyEvent("L", { ctrlKey: true }) },
        { commands: [{ command: "focus-path-input" }], preventDefault: true },
      ],
      [
        "meta+f filter focus",
        { activeTab, event: keyEvent("f", { metaKey: true }) },
        { commands: [{ command: "focus-filter-input" }], preventDefault: true },
      ],
      [
        "ctrl+r refresh with an active tab",
        { activeTab, event: keyEvent("r", { ctrlKey: true }) },
        { commands: [{ command: "refresh-prefix", tab: activeTab }], preventDefault: true },
      ],
      [
        "ctrl+r refresh without an active tab",
        { event: keyEvent("r", { ctrlKey: true }) },
        { commands: [], preventDefault: true },
      ],
      [
        "ctrl+w tab close",
        { event: keyEvent("w", { ctrlKey: true }) },
        { commands: [{ command: "close-active-tab" }], preventDefault: true },
      ],
      [
        "ctrl+i inspector toggle",
        { event: keyEvent("i", { ctrlKey: true }) },
        { commands: [{ command: "toggle-inspector" }], preventDefault: true },
      ],
      [
        "ctrl+d download",
        { event: keyEvent("d", { ctrlKey: true }) },
        { commands: [{ command: "request-download" }], preventDefault: true },
      ],
      [
        "meta+u upload",
        { event: keyEvent("u", { metaKey: true }) },
        { commands: [{ command: "request-upload" }], preventDefault: true },
      ],
      [
        "ctrl+c key copy",
        { event: keyEvent("c", { ctrlKey: true }) },
        { commands: [{ command: "copy-selection", kind: "key" }], preventDefault: true },
      ],
      [
        "ctrl+shift+c uri copy",
        { event: keyEvent("c", { ctrlKey: true, shiftKey: true }) },
        { commands: [{ command: "copy-selection", kind: "uri" }], preventDefault: true },
      ],
      [
        "ctrl+a select all",
        { event: keyEvent("a", { ctrlKey: true }) },
        { commands: [{ command: "select-all-loaded" }], preventDefault: true },
      ],
      ["unmapped ctrl+x", { event: keyEvent("x", { ctrlKey: true }) }, ignored],
    ])("plans %s", (_name, patch, expected) => {
      expect(resolveShortcutPlan(patch)).toEqual(expected);
    });

    it.each(["d", "u", "c", "a"])(
      "ignores ctrl+%s without object-context keyboard focus",
      (key) => {
        expect(
          resolveShortcutPlan({
            event: keyEvent(key, { ctrlKey: true }),
            objectContextHasKeyboardFocus: false,
          }),
        ).toEqual(ignored);
      },
    );
  });

  describe("object selection commands", () => {
    it.each<PlanCase>([
      [
        "Escape clears the selection",
        { activeTab: selectedTab, event: keyEvent("Escape"), selectedRows: [objectRow] },
        { commands: [{ command: "clear-selected-rows" }], preventDefault: true },
      ],
      [
        "Delete requests deletion",
        { activeTab: selectedTab, event: keyEvent("Delete"), selectedRows: [objectRow] },
        { commands: [{ command: "request-delete" }], preventDefault: true },
      ],
      [
        "F2 opens rename",
        { activeTab: selectedTab, event: keyEvent("F2"), selectedRows: [objectRow] },
        { commands: [{ command: "open-single-object-rename" }], preventDefault: true },
      ],
      [
        "F2 opens rename for a multi-row selection",
        {
          activeTab: selectedTab,
          event: keyEvent("F2"),
          selectedRows: [objectRow, { ...objectRow, id: "object:README.md", key: "README.md" }],
        },
        { commands: [{ command: "open-single-object-rename" }], preventDefault: true },
      ],
      [
        "F2 opens rename for a prefix row",
        { activeTab: selectedTab, event: keyEvent("F2"), selectedRows: [prefixRow] },
        { commands: [{ command: "open-single-object-rename" }], preventDefault: true },
      ],
      [
        "Escape still clears without object-context keyboard focus",
        {
          activeTab: selectedTab,
          event: keyEvent("Escape"),
          objectContextHasKeyboardFocus: false,
          selectedRows: [objectRow],
        },
        { commands: [{ command: "clear-selected-rows" }], preventDefault: true },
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
          commands: [{ command: "preview-object", key: objectRow.key }],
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
      [
        "ctrl+c in a textarea",
        { event: keyEvent("c", { ctrlKey: true, target: editable("textarea") }) },
        ignored,
      ],
      [
        "ctrl+l, which still focuses the path input",
        { event: keyEvent("l", { ctrlKey: true, target: editable() }) },
        { commands: [{ command: "focus-path-input" }], preventDefault: true },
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
  it.each<[name: string, options: Parameters<typeof resolvePreviewShortcut>[0], expected: unknown]>(
    [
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
    ],
  )("%s", (_name, options, expected) => {
    expect(resolvePreviewShortcut(options)).toEqual(expected);
  });
});

describe("app keyboard shortcut focus scopes", () => {
  it("identifies persisted active object selection", () => {
    expect(hasActiveObjectSelection()).toBe(false);
    expect(hasActiveObjectSelection(makeTab())).toBe(false);
    expect(hasActiveObjectSelection(makeTab({ selectedKeys: ["manifest.json"] }))).toBe(true);
    expect(hasActiveObjectSelection(makeTab({ selectedRowIds: ["object:manifest.json"] }))).toBe(
      true,
    );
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

  it.each([
    "alert-dialog-content",
    "context-menu-content",
    "dialog-content",
    "dropdown-menu-content",
    "sheet-content",
  ])("recognizes an open %s element", (slot) => {
    const surface = document.createElement("div");
    surface.dataset.slot = slot;
    surface.dataset.open = "";
    document.body.append(surface);

    expect(hasOpenAppTransientSurfaceElement(document)).toBe(true);
  });

  it("treats a closed surface element and an all-false state as inactive", () => {
    const closedDialog = document.createElement("div");
    closedDialog.dataset.slot = "dialog-content";
    closedDialog.dataset.closed = "";
    document.body.append(closedDialog);

    expect(hasOpenAppTransientSurfaceElement(document)).toBe(false);
    expect(isAppTransientSurfaceOpen(NO_TRANSIENT_SURFACES)).toBe(false);
  });
});

describe("app keyboard shortcut command runner", () => {
  it.each<[AppKeyboardShortcutCommand, keyof RunnerActions]>([
    [{ command: "clear-selected-rows" }, "clearSelectedRows"],
    [{ command: "request-delete" }, "requestDelete"],
    [{ command: "open-single-object-rename" }, "openSingleObjectRename"],
    [{ command: "focus-path-input" }, "focusPathInput"],
    [{ command: "focus-filter-input" }, "focusFilterInput"],
    [{ command: "close-active-tab" }, "closeActiveTab"],
    [{ command: "toggle-inspector" }, "toggleInspector"],
    [{ command: "request-download" }, "requestDownload"],
    [{ command: "request-upload" }, "requestUpload"],
    [{ command: "select-all-loaded" }, "selectAllLoaded"],
  ])("dispatches $0.command to its matching action", (command, action) => {
    const actions = runnerActions();

    createAppKeyboardShortcutCommandRunner(actions)(command);

    expect(actions[action]).toHaveBeenCalledOnce();
  });

  it("passes command payloads through unchanged", () => {
    const actions = runnerActions();
    const tab = makeTab();

    runAppKeyboardShortcutCommand({ command: "preview-object", key: "manifest.json" }, actions);
    runAppKeyboardShortcutCommand({ command: "refresh-prefix", tab }, actions);
    runAppKeyboardShortcutCommand({ command: "copy-selection", kind: "uri" }, actions);

    expect(actions.previewObject).toHaveBeenCalledWith("manifest.json");
    expect(actions.refreshPrefix).toHaveBeenCalledWith(tab);
    expect(actions.copySelection).toHaveBeenCalledWith("uri");
  });
});

describe("app keyboard shortcut focus actions", () => {
  afterEach(() => document.body.replaceChildren());

  it("focuses and selects path and filter inputs when present", () => {
    const pathInput = inputWithValue("s3://example-backups/docs/");
    const filterInput = inputWithValue("readme");
    const { focusFilterInput, focusPathInput } = createInputFocusActions({
      filterInputRef: { current: filterInput },
      pathInputRef: { current: pathInput },
    });

    document.body.append(pathInput, filterInput);
    focusPathInput();
    expect(document.activeElement).toBe(pathInput);
    expect(selectedText(pathInput)).toBe("s3://example-backups/docs/");

    focusFilterInput();
    expect(document.activeElement).toBe(filterInput);
    expect(selectedText(filterInput)).toBe("readme");
  });

  it("ignores missing input refs", () => {
    const actions = createInputFocusActions({
      filterInputRef: { current: null },
      pathInputRef: { current: null },
    });

    expect(() => actions.focusPathInput()).not.toThrow();
    expect(() => actions.focusFilterInput()).not.toThrow();
  });
});

function runnerActions(): RunnerActions {
  return {
    clearSelectedRows: vi.fn<() => void>(),
    closeActiveTab: vi.fn<() => void>(),
    copySelection: vi.fn<(kind: CopySelectionKind) => void>(),
    focusFilterInput: vi.fn<() => void>(),
    focusPathInput: vi.fn<() => void>(),
    openSingleObjectRename: vi.fn<() => void>(),
    previewObject: vi.fn<(key: string) => void>(),
    refreshPrefix: vi.fn<RunnerActions["refreshPrefix"]>(),
    requestDelete: vi.fn<() => void>(),
    requestDownload: vi.fn<() => void>(),
    requestUpload: vi.fn<() => void>(),
    selectAllLoaded: vi.fn<() => void>(),
    toggleInspector: vi.fn<() => void>(),
  };
}

function inputWithValue(value: string): HTMLInputElement {
  const input = document.createElement("input");
  input.value = value;
  return input;
}

function selectedText(input: HTMLInputElement): string {
  return input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
}
