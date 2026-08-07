/* @vitest-environment happy-dom */
import type { KeyboardEvent, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { ObjectSelectionCleanupActions } from "./objectSelectionControllerTypes.js";
import {
  createObjectSelectionKeyboardEventHandler,
  dispatchKeyboardContextMenu,
  keyboardContextMenuPosition,
  objectSelectionKeyboardPageSize,
} from "./objectSelectionKeyboardEventHandler.js";
import { objectRowElementId } from "../object-table/objectTableRowPresentationModel.js";
import type { ObjectSelectionKeyboardActions } from "./objectSelectionKeyboardActions.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;
const rows = [objectRow("a"), objectRow("b")];

afterEach(() => {
  document.body.replaceChildren();
});

describe("objectSelectionKeyboardEventHandler", () => {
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
    const table = { clientHeight: 340 } as HTMLDivElement;

    expect(objectSelectionKeyboardPageSize({ current: table })).toBe(9);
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

function handlerOptions(): Omit<
  Parameters<typeof createObjectSelectionKeyboardEventHandler>[0],
  "executeKeyboardPlan"
> {
  return {
    activeTab: activeTab(),
    cleanupActions: cleanupActions(),
    rows,
    tableRef: tableRefWithBounds({ left: 0, top: 0 }),
    visibleRows: rows,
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
