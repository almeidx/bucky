import type { MouseEvent } from "react";
import { vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { ContextMenuState } from "../../../state/contextMenuStore.js";
import type { ObjectSelectionFocusActions } from "./objectSelectionControllerTypes.js";
import { createObjectSelectionContextMenuActions } from "./objectSelectionContextMenuActions.js";
import { createObjectSelectionContextMenuController } from "./objectSelectionContextMenuController.js";

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;

export type ApplySelectedRows = (selectedRows: ObjectRow[]) => Promise<boolean>;

interface ContextMenuActionsHarnessOptions {
  activeTab?: BrowseTabState;
  applySelectedRows?: ApplySelectedRows;
  rows?: ObjectRow[];
  visibleRows?: ObjectRow[];
}

export function createContextMenuActionsHarness(options: ContextMenuActionsHarnessOptions = {}) {
  const rows = options.rows ?? [
    contextMenuObjectRow("a"),
    contextMenuPrefixRow(),
    contextMenuObjectRow("b"),
  ];
  const visibleRows = options.visibleRows ?? rows;
  const focusActions: ObjectSelectionFocusActions = {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectionAnchorRowId: vi.fn<(rowId: string | undefined) => void>(),
  };
  const applySelectedRows = vi.fn<ApplySelectedRows>(
    options.applySelectedRows ?? (async () => true),
  );
  const showContextMenu = vi.fn<(menu: ContextMenuState) => void>();
  const actions = createObjectSelectionContextMenuActions({
    focusActions,
    latestActiveTab: () => ("activeTab" in options ? options.activeTab : contextMenuActiveTab()),
    latestRows: () => rows,
    latestVisibleRows: () => visibleRows,
    applySelectedRows,
    showContextMenu,
  });

  return {
    actions,
    applySelectedRows,
    focusActions,
    showContextMenu,
  };
}

export function createContextMenuControllerHarness(options: ContextMenuActionsHarnessOptions = {}) {
  const rows = options.rows ?? [contextMenuObjectRow("a"), contextMenuObjectRow("b")];
  const visibleRows = options.visibleRows ?? rows;
  const focusActions: ObjectSelectionFocusActions = {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectionAnchorRowId: vi.fn<(rowId: string | undefined) => void>(),
  };
  const showContextMenu = vi.fn<(menu: ContextMenuState) => void>();
  const controller = createObjectSelectionContextMenuController({
    focusActions,
    latestActiveTab: () => ("activeTab" in options ? options.activeTab : contextMenuActiveTab()),
    latestRows: () => rows,
    latestVisibleRows: () => visibleRows,
    applySelectedRows: vi.fn<ApplySelectedRows>(options.applySelectedRows ?? (async () => true)),
    showContextMenu,
  });

  return {
    controller,
    showContextMenu,
  };
}

export function contextMenuEvent({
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

export function contextMenuActiveTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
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

export function contextMenuObjectRow(name: "a" | "b"): ObjectRow {
  return {
    id: `object:reports/${name}.txt`,
    type: "object",
    key: `reports/${name}.txt`,
    displayName: `${name}.txt`,
    size: 1,
  };
}

export function contextMenuPrefixRow(): ObjectRow {
  return {
    id: "prefix:reports/",
    type: "prefix",
    key: "reports/",
    displayName: "reports/",
  };
}
