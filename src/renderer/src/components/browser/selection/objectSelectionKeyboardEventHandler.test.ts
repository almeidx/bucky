/* @vitest-environment happy-dom */
import type { KeyboardEvent, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import { clearFilterDraft, setFilterDraft } from "../../../state/filterDraftStore.js";
import {
  getObjectPageRows,
  resetObjectPage,
  setObjectPage,
} from "../../../state/objectPageStore.js";
import {
  getRendererActiveTab,
  resetRendererSnapshot,
  setRendererSnapshot,
} from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot } from "../../app/appRenderPropsStateTestFixtures.js";
import {
  browserConnection,
  browserObjectPage,
  browserTab,
  browserViewObjectRows,
} from "../shell/browserViewModelStateTestHelpers.js";
import { getVisibleObjectRows } from "../shell/useBrowserViewModel.js";
import type {
  ObjectSelectionCleanupActions,
  ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";
import {
  createObjectSelectionKeyboardEventHandler,
  dispatchKeyboardContextMenu,
  keyboardContextMenuPosition,
  objectSelectionKeyboardPageSize,
} from "./objectSelectionKeyboardEventHandler.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import {
  createObjectSelectionKeyboardActions,
  type ObjectSelectionKeyboardActions,
  type ObjectSelectionKeyboardActionsOptions,
} from "./objectSelectionKeyboardActions.js";
import { createObjectSelectionKeyboardController } from "./objectSelectionKeyboardController.js";
import type { ObjectSelectionKeyboardPlan } from "./objectSelectionKeyboardPlan.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;
const rows = [objectRow("a"), objectRow("b")];

afterEach(() => {
  document.body.replaceChildren();
  clearFilterDraft();
  resetObjectPage();
  resetRendererSnapshot();
});

describe("objectSelectionKeyboardEventHandler", () => {
  it.each(["a", "Tab", "ArrowLeft", "F10"])(
    "ignores %s without reading listing state or measuring the table",
    async (key) => {
      const options = handlerOptions();
      const latestActiveTab = vi.fn<typeof options.latestActiveTab>(options.latestActiveTab);
      const latestFocusedRowId = vi.fn<typeof options.latestFocusedRowId>(
        options.latestFocusedRowId,
      );
      const latestNavigationRowId = vi.fn<typeof options.latestNavigationRowId>(
        options.latestNavigationRowId,
      );
      const latestRows = vi.fn<typeof options.latestRows>(options.latestRows);
      const latestSelectionAnchorRowId = vi.fn<typeof options.latestSelectionAnchorRowId>(
        options.latestSelectionAnchorRowId,
      );
      const latestVisibleRows = vi.fn<typeof options.latestVisibleRows>(options.latestVisibleRows);
      const table = tableWithRenderedGeometry({ clientHeight: 340, rowHeight: 40, sortHeight: 50 });
      const measureRows = vi.spyOn(table, "querySelectorAll");
      const executeKeyboardPlan = executeKeyboardPlanMock();
      const event = keyEvent({ key });
      const handler = createObjectSelectionKeyboardEventHandler({
        ...options,
        latestActiveTab,
        latestFocusedRowId,
        latestNavigationRowId,
        latestRows,
        latestSelectionAnchorRowId,
        latestVisibleRows,
        tableRef: { current: table },
        executeKeyboardPlan,
      });

      await handler.handleTableKeyDown(event);

      for (const reader of [
        latestActiveTab,
        latestFocusedRowId,
        latestNavigationRowId,
        latestRows,
        latestSelectionAnchorRowId,
        latestVisibleRows,
      ]) {
        expect(reader).not.toHaveBeenCalled();
      }
      expect(measureRows).not.toHaveBeenCalled();
      expect(executeKeyboardPlan).not.toHaveBeenCalled();
      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(event.stopPropagation).not.toHaveBeenCalled();
    },
  );

  it("ignores table keys while a preview is open without reading rows", async () => {
    const options = handlerOptions();
    const latestRows = vi.fn<typeof options.latestRows>(options.latestRows);
    const latestVisibleRows = vi.fn<typeof options.latestVisibleRows>(options.latestVisibleRows);
    const executeKeyboardPlan = executeKeyboardPlanMock();
    const handler = createObjectSelectionKeyboardEventHandler({
      ...options,
      cleanupActions: { ...options.cleanupActions, isPreviewOverlayOpen: () => true },
      latestRows,
      latestVisibleRows,
      executeKeyboardPlan,
    });
    const event = keyEvent({ key: "Escape" });

    await handler.handleTableKeyDown(event);

    expect(latestRows).not.toHaveBeenCalled();
    expect(latestVisibleRows).not.toHaveBeenCalled();
    expect(executeKeyboardPlan).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });

  it("reads the current visible rows and focus for each keyboard action", async () => {
    let currentTab: BrowseTabState | undefined;
    let currentRows: ObjectRow[] = [];
    let currentVisibleRows: ObjectRow[] = [];
    let focusedRowId: string | undefined;
    const executeKeyboardPlan = executeKeyboardPlanMock();
    const handler = createObjectSelectionKeyboardEventHandler({
      ...handlerOptions(),
      latestActiveTab: () => currentTab,
      latestFocusedRowId: () => focusedRowId,
      latestRows: () => currentRows,
      latestVisibleRows: () => currentVisibleRows,
      executeKeyboardPlan,
    });

    currentTab = activeTab();
    currentRows = rows;
    currentVisibleRows = [rows[1]!];
    focusedRowId = rows[1]!.id;
    await handler.handleTableKeyDown(keyEvent({ key: "Enter" }));

    const refreshedRow = { ...rows[0]!, size: 123 };
    currentTab = activeTab({ id: "tab-2" as TabId });
    currentRows = [refreshedRow];
    currentVisibleRows = currentRows;
    focusedRowId = refreshedRow.id;
    await handler.handleTableKeyDown(keyEvent({ key: "Enter" }));

    expect(executeKeyboardPlan).toHaveBeenNthCalledWith(1, {
      kind: "open-row",
      preventDefault: true,
      row: rows[1],
      stopPropagation: false,
    });
    expect(executeKeyboardPlan).toHaveBeenNthCalledWith(2, {
      kind: "open-row",
      preventDefault: true,
      row: refreshedRow,
      stopPropagation: false,
    });
  });

  it("selects the current draft-filtered rows before a render updates the handler", async () => {
    const executeKeyboardPlan = executeKeyboardPlanMock();
    const handler = createObjectSelectionKeyboardEventHandler({
      ...handlerOptions(),
      latestActiveTab: getRendererActiveTab,
      latestRows: getObjectPageRows,
      latestVisibleRows: getVisibleObjectRows,
      executeKeyboardPlan,
    });
    const tab = browserTab({
      filterText: "gamma",
      sort: { column: "name", direction: "asc", complete: true },
    });
    const listing = browserViewObjectRows();
    const [beta, gamma, alpha] = listing;
    setRendererSnapshot(makeSnapshot(browserConnection(), tab));
    setObjectPage(browserObjectPage(listing));
    expect(getVisibleObjectRows()).toEqual([gamma]);

    setFilterDraft(tab.id, "text");
    await handler.handleTableKeyDown(keyEvent({ key: "ArrowDown", shiftKey: true }));

    expect(executeKeyboardPlan).toHaveBeenNthCalledWith(1, {
      focusedRow: beta,
      kind: "select-rows",
      preventDefault: true,
      selectionAnchorRowId: alpha!.id,
      selectedRows: [alpha, beta],
      stopPropagation: false,
    });

    clearFilterDraft();
    await handler.handleTableKeyDown(keyEvent({ key: "ArrowDown", shiftKey: true }));

    expect(executeKeyboardPlan).toHaveBeenNthCalledWith(2, {
      focusedRow: gamma,
      kind: "select-rows",
      preventDefault: true,
      selectionAnchorRowId: gamma!.id,
      selectedRows: [gamma],
      stopPropagation: false,
    });
  });

  it("measures row capacity only for page movement", async () => {
    const table = tableWithRenderedGeometry({ clientHeight: 340, rowHeight: 40, sortHeight: 50 });
    const measureRows = vi.spyOn(table, "querySelectorAll");
    const handler = createObjectSelectionKeyboardEventHandler({
      ...handlerOptions(),
      tableRef: { current: table },
      executeKeyboardPlan: executeKeyboardPlanMock(),
    });

    for (const key of ["ArrowDown", "ArrowUp", "Home", "End", "Enter", "Escape"]) {
      await handler.handleTableKeyDown(keyEvent({ key }));
    }
    expect(measureRows).not.toHaveBeenCalled();

    await handler.handleTableKeyDown(keyEvent({ key: "PageDown" }));
    await handler.handleTableKeyDown(keyEvent({ key: "PageUp" }));
    expect(measureRows).toHaveBeenCalledTimes(2);
  });

  it("applies event disposition and table-bound context menu coordinates", async () => {
    const executeKeyboardPlan = executeKeyboardPlanMock();
    const event = keyEvent({ key: "ContextMenu" });
    const handler = createObjectSelectionKeyboardEventHandler({
      ...handlerOptions(),
      tableRef: tableRefWithBounds({ left: 100, top: 200 }),
      executeKeyboardPlan,
    });

    await handler.handleTableKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).not.toHaveBeenCalled();
    expect(executeKeyboardPlan).toHaveBeenCalledWith(
      {
        kind: "open-context-menu",
        index: 0,
        preventDefault: true,
        row: objectRow("a"),
        stopPropagation: false,
      },
      { contextMenuPosition: { x: 124, y: 248 } },
    );
  });

  it("uses fallback coordinates when table bounds are unavailable", () => {
    expect(keyboardContextMenuPosition({ current: null })).toEqual({ x: 24, y: 48 });
  });

  it("dispatches keyboard context menus through the active row trigger", async () => {
    const executeKeyboardPlan = executeKeyboardPlanMock();
    const rowElement = document.createElement("tr");
    const received = vi.fn<(event: MouseEvent) => void>();
    rowElement.id = objectRowElementId(objectRow("a").id);
    rowElement.addEventListener("contextmenu", received);
    document.body.append(rowElement);
    const handler = createObjectSelectionKeyboardEventHandler({
      ...handlerOptions(),
      tableRef: tableRefWithBounds({ left: 100, top: 200 }),
      executeKeyboardPlan,
    });

    await handler.handleTableKeyDown(keyEvent({ key: "F10", shiftKey: true }));

    expect(executeKeyboardPlan).not.toHaveBeenCalled();
    expect(received).toHaveBeenCalledOnce();
    expect(received.mock.lastCall?.[0]).toMatchObject({
      bubbles: true,
      cancelable: true,
      clientX: 124,
      clientY: 248,
    });
  });

  it("returns false when an active row trigger is not mounted", () => {
    expect(dispatchKeyboardContextMenu(objectRow("a"), { x: 12, y: 34 })).toBe(false);
  });

  it("derives page movement from the visible data-row capacity", () => {
    const table = tableWithRenderedGeometry({ clientHeight: 340, rowHeight: 40, sortHeight: 50 });

    expect(objectSelectionKeyboardPageSize({ current: table })).toBe(7);
    expect(objectSelectionKeyboardPageSize({ current: null })).toBe(10);
  });

  it("stops propagation for escape clear-selection plans", async () => {
    const executeKeyboardPlan = executeKeyboardPlanMock();
    const event = keyEvent({ key: "Escape" });
    const handler = createObjectSelectionKeyboardEventHandler({
      ...handlerOptions(),
      executeKeyboardPlan,
    });

    await handler.handleTableKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(executeKeyboardPlan).toHaveBeenCalledWith({
      kind: "clear-selection",
      preventDefault: true,
      stopPropagation: true,
    });
  });
});

describe("objectSelectionKeyboardActions", () => {
  it("clears selection for clear-selection plans", async () => {
    const harness = createKeyboardActionsHarness();

    await harness.actions.executeKeyboardPlan({
      kind: "clear-selection",
      preventDefault: true,
      stopPropagation: true,
    });

    expect(harness.clearSelectedRows).toHaveBeenCalledOnce();
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
  });

  it("opens keyboard context menus at the supplied coordinates", async () => {
    const harness = createKeyboardActionsHarness();
    const plan: ObjectSelectionKeyboardPlan = {
      kind: "open-context-menu",
      index: 1,
      preventDefault: true,
      row: objectRow("b"),
      stopPropagation: false,
    };

    await harness.actions.executeKeyboardPlan(plan, {
      contextMenuPosition: { x: 124, y: 248 },
    });

    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("b"), 1, 124, 248);
  });

  it("uses the existing keyboard context-menu fallback without supplied coordinates", async () => {
    const harness = createKeyboardActionsHarness();

    await harness.actions.executeKeyboardPlan({
      kind: "open-context-menu",
      index: 0,
      preventDefault: true,
      row: objectRow("a"),
      stopPropagation: false,
    });

    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("a"), 0, 24, 48);
  });

  it("writes focus and applies selected rows for selection plans", async () => {
    const harness = createKeyboardActionsHarness();

    await harness.actions.executeKeyboardPlan({
      focusedRow: objectRow("b"),
      kind: "select-rows",
      preventDefault: true,
      selectionAnchorRowId: objectRow("a").id,
      selectedRows: [objectRow("a"), objectRow("b")],
      stopPropagation: false,
    });

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(objectRow("a").id);
    expect(harness.applySelectedRows).toHaveBeenCalledWith([objectRow("a"), objectRow("b")]);
  });

  it("opens rows for open-row plans and ignores noop plans", async () => {
    const harness = createKeyboardActionsHarness();

    await harness.actions.executeKeyboardPlan({
      kind: "open-row",
      preventDefault: true,
      row: objectRow("a"),
      stopPropagation: false,
    });
    await harness.actions.executeKeyboardPlan({
      kind: "noop",
      preventDefault: false,
      stopPropagation: false,
    });

    expect(harness.openRow).toHaveBeenCalledWith(objectRow("a"));
    expect(harness.clearSelectedRows).not.toHaveBeenCalled();
    expect(harness.applySelectedRows).not.toHaveBeenCalled();
  });
});

describe("objectSelectionKeyboardController", () => {
  it("applies keyboard event disposition and opens context menus from table bounds", async () => {
    const harness = createKeyboardControllerHarness({
      tableRef: tableRefWithBounds({ left: 100, top: 200 }),
    });
    const event = keyEvent({ key: "ContextMenu" });

    await harness.controller.handleTableKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).not.toHaveBeenCalled();
    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("a"), 0, 124, 248);
  });

  it("uses keyboard context-menu fallback coordinates without table bounds", async () => {
    const harness = createKeyboardControllerHarness({
      tableRef: { current: null },
    });

    await harness.controller.handleTableKeyDown(keyEvent({ key: "ContextMenu" }));

    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("a"), 0, 24, 48);
  });

  it("stops propagation for Escape clear-selection plans", async () => {
    const harness = createKeyboardControllerHarness();
    const event = keyEvent({ key: "Escape" });

    await harness.controller.handleTableKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(harness.clearSelectedRows).toHaveBeenCalledOnce();
  });

  it("exposes keyboard focus row and index helpers", () => {
    const focusedRow = rows[1]!;
    expect(focusedRow).toBeDefined();
    const harness = createKeyboardControllerHarness({
      focusedRowId: focusedRow.id,
    });

    expect(harness.controller.rowAtKeyboardFocus(activeTab())).toEqual(objectRow("b"));
    expect(harness.controller.currentKeyboardRowIndex(activeTab())).toBe(1);
  });
});

function handlerOptions(): Omit<
  Parameters<typeof createObjectSelectionKeyboardEventHandler>[0],
  "executeKeyboardPlan"
> {
  return {
    cleanupActions: cleanupActions(),
    latestActiveTab: activeTab,
    latestFocusedRowId: () => undefined,
    latestNavigationRowId: () => undefined,
    latestRows: () => rows,
    latestSelectionAnchorRowId: () => undefined,
    latestVisibleRows: () => rows,
    tableRef: tableRefWithBounds({ left: 0, top: 0 }),
  };
}

function createKeyboardActionsHarness() {
  const focusActions = keyboardFocusActions();
  const applySelectedRows = vi.fn<ObjectSelectionKeyboardActionsOptions["applySelectedRows"]>(
    async () => true,
  );
  const clearSelectedRows = vi.fn<ObjectSelectionKeyboardActionsOptions["clearSelectedRows"]>(
    async () => undefined,
  );
  const openContextMenuForRow = vi.fn<
    ObjectSelectionKeyboardActionsOptions["openContextMenuForRow"]
  >(async () => undefined);
  const openRow = vi.fn<ObjectSelectionKeyboardActionsOptions["openRow"]>(async () => undefined);
  const actions = createObjectSelectionKeyboardActions({
    focusActions,
    applySelectedRows,
    clearSelectedRows,
    openContextMenuForRow,
    openRow,
  });

  return {
    actions,
    applySelectedRows,
    clearSelectedRows,
    focusActions,
    openContextMenuForRow,
    openRow,
  };
}

function createKeyboardControllerHarness(
  options: {
    focusedRowId?: string;
    tableRef?: RefObject<HTMLDivElement | null>;
  } = {},
) {
  const focusActions = keyboardFocusActions();
  const applySelectedRows = vi.fn<(selectedRows: ObjectRow[]) => Promise<boolean>>(
    async () => true,
  );
  const clearSelectedRows = vi.fn<() => Promise<void>>(async () => undefined);
  const openContextMenuForRow = vi.fn<
    (row: ObjectRow, index: number, x: number, y: number) => Promise<void>
  >(async () => undefined);
  const openRow = vi.fn<(row: ObjectRow) => Promise<void>>(async () => undefined);
  const controller = createObjectSelectionKeyboardController({
    cleanupActions: cleanupActions(),
    focusActions,
    latestActiveTab: activeTab,
    latestFocusedRowId: () => options.focusedRowId,
    latestNavigationRowId: () => options.focusedRowId,
    latestRows: () => rows,
    latestSelectionAnchorRowId: () => undefined,
    latestVisibleRows: () => rows,
    tableRef: options.tableRef ?? tableRefWithBounds({ left: 0, top: 0 }),
    applySelectedRows,
    clearSelectedRows,
    openContextMenuForRow,
    openRow,
  });

  return {
    clearSelectedRows,
    controller,
    openContextMenuForRow,
  };
}

function executeKeyboardPlanMock(): ObjectSelectionKeyboardActions["executeKeyboardPlan"] {
  return vi.fn<ObjectSelectionKeyboardActions["executeKeyboardPlan"]>(async () => undefined);
}

function cleanupActions(): ObjectSelectionCleanupActions {
  return {
    clearInspectorDetails: vi.fn<() => void>(),
    clearPreview: vi.fn<() => void>(),
    isPreviewOverlayOpen: vi.fn<() => boolean>(() => false),
  };
}

function keyboardFocusActions(): ObjectSelectionFocusActions {
  return {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectionAnchorRowId: vi.fn<(rowId: string | undefined) => void>(),
  };
}

function keyEvent({
  key,
  shiftKey = false,
}: {
  key: string;
  shiftKey?: boolean;
}): KeyboardEvent<HTMLDivElement> {
  return {
    key,
    shiftKey,
    preventDefault: vi.fn<() => void>(),
    stopPropagation: vi.fn<() => void>(),
  } as unknown as KeyboardEvent<HTMLDivElement>;
}

function tableRefWithBounds({
  left,
  top,
}: {
  left: number;
  top: number;
}): RefObject<HTMLDivElement | null> {
  return {
    current: {
      getBoundingClientRect: () => ({ left, top }),
    } as HTMLDivElement,
  };
}

function tableWithRenderedGeometry({
  clientHeight,
  rowHeight,
  sortHeight,
}: {
  clientHeight: number;
  rowHeight: number;
  sortHeight: number;
}): HTMLDivElement {
  const table = document.createElement("div");
  Object.defineProperty(table, "clientHeight", { value: clientHeight });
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
  return table;
}

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "reports/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

function objectRow(name: "a" | "b"): ObjectRow {
  return {
    id: `object:reports/${name}.txt`,
    type: "object",
    key: `reports/${name}.txt`,
    displayName: `${name}.txt`,
  };
}
