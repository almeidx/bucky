import type { KeyboardEvent, RefObject } from "react";
import { describe, expect, it, vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type {
  ObjectSelectionCleanupActions,
  ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";
import { createObjectSelectionKeyboardController } from "./objectSelectionKeyboardController.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;
const rows = [objectRow("a"), objectRow("b")];

describe("objectSelectionKeyboardController", () => {
  it("applies keyboard event disposition and opens context menus from table bounds", async () => {
    const harness = createHarness({
      tableRef: tableRefWithBounds({ left: 100, top: 200 }),
    });
    const event = keyEvent({ key: "ContextMenu" });

    await harness.controller.handleTableKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).not.toHaveBeenCalled();
    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("a"), 0, 124, 248);
  });

  it("uses keyboard context-menu fallback coordinates without table bounds", async () => {
    const harness = createHarness({
      tableRef: { current: null },
    });

    await harness.controller.handleTableKeyDown(keyEvent({ key: "ContextMenu" }));

    expect(harness.openContextMenuForRow).toHaveBeenCalledWith(objectRow("a"), 0, 24, 48);
  });

  it("stops propagation for Escape clear-selection plans", async () => {
    const harness = createHarness();
    const event = keyEvent({ key: "Escape" });

    await harness.controller.handleTableKeyDown(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(harness.clearSelectedRows).toHaveBeenCalledOnce();
  });

  it("exposes keyboard focus row and index helpers", () => {
    const focusedRow = rows[1]!;
    expect(focusedRow).toBeDefined();
    const harness = createHarness({
      focusedRowId: focusedRow.id,
    });

    expect(harness.controller.rowAtKeyboardFocus(activeTab())).toEqual(objectRow("b"));
    expect(harness.controller.currentKeyboardRowIndex(activeTab())).toBe(1);
  });
});

function createHarness(
  options: {
    focusedRowId?: string;
    tableRef?: RefObject<HTMLDivElement | null>;
  } = {},
) {
  const cleanupActions: ObjectSelectionCleanupActions = {
    clearInspectorDetails: vi.fn<() => void>(),
    clearPreview: vi.fn<() => void>(),
    isPreviewOverlayOpen: vi.fn<() => boolean>(() => false),
  };
  const focusActions: ObjectSelectionFocusActions = {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectedIndexAnchor: vi.fn<(index: number | undefined) => void>(),
  };
  const applySelectedRows = vi.fn<(selectedRows: ObjectRow[]) => Promise<boolean>>(
    async () => true,
  );
  const clearSelectedRows = vi.fn<() => Promise<void>>(async () => undefined);
  const openContextMenuForRow = vi.fn<
    (row: ObjectRow, index: number, x: number, y: number) => Promise<void>
  >(async () => undefined);
  const openRow = vi.fn<(row: ObjectRow) => Promise<void>>(async () => undefined);
  const controller = createObjectSelectionKeyboardController({
    activeTab: activeTab(),
    cleanupActions,
    focusActions,
    focusedRowId: options.focusedRowId,
    rows,
    tableRef: options.tableRef ?? tableRefWithBounds({ left: 0, top: 0 }),
    visibleRows: rows,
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
