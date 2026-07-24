import type { MouseEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { ContextMenuState } from "../../../state/contextMenuStore.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";
import { createObjectSelectionContextMenuController } from "./objectSelectionContextMenuController.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;

describe("objectSelectionContextMenuController", () => {
  it("prevents row context-menu events and applies zero-coordinate fallbacks", async () => {
    const harness = createHarness({
      activeTab: activeTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [objectRow("a").id],
      }),
    });
    const event = contextMenuEvent({ clientX: 0, clientY: 0 });

    await harness.controller.openRowContextMenu(objectRow("a"), 0, event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(harness.showContextMenu).toHaveBeenCalledWith(
      expect.objectContaining({
        x: 24,
        y: 24,
        rows: [objectRow("a")],
        triggerId: objectRow("a").id,
      }),
    );
  });
});

function createHarness(options: { activeTab?: BrowseTabState } = {}) {
  const rows = [objectRow("a"), objectRow("b")];
  const focusActions: ObjectSelectionFocusActions = {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectedIndexAnchor: vi.fn<(index: number | undefined) => void>(),
  };
  const showContextMenu = vi.fn<(menu: ContextMenuState) => void>();
  const controller = createObjectSelectionContextMenuController({
    activeTab: "activeTab" in options ? options.activeTab : activeTab(),
    focusActions,
    rows,
    visibleRows: rows,
    applySelectedRows: vi.fn<(selectedRows: ObjectRow[]) => Promise<boolean>>(async () => true),
    showContextMenu,
  });

  return {
    controller,
    showContextMenu,
  };
}

function contextMenuEvent({
  clientX,
  clientY,
}: {
  clientX: number;
  clientY: number;
}): MouseEvent<HTMLTableRowElement> {
  return {
    clientX,
    clientY,
    preventDefault: vi.fn<() => void>(),
    stopPropagation: vi.fn<() => void>(),
  } as unknown as MouseEvent<HTMLTableRowElement>;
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
    size: 1,
  };
}
