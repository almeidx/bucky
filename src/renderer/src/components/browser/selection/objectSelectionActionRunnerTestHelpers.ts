import { vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import {
  createObjectSelectionActions,
  type ObjectSelectionActionRunnerOptions,
  type PointerSelectionModifiers,
} from "./objectSelectionActionRunner.js";
import type {
  ObjectSelectionCleanupActions,
  ObjectSelectionFocusActions,
} from "./objectSelectionControllerTypes.js";

export type UpdateViewState = ObjectSelectionActionRunnerOptions["updateViewState"];

const tabId = "tab-1" as TabId;
const connectionId = "connection-1" as ConnectionId;

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    focusedRowId?: string;
    selectionAnchorRowId?: string;
    updateViewState?: UpdateViewState;
    visibleRows?: ObjectRow[];
  } = {},
) {
  const visibleRows = options.visibleRows ?? [objectRow("a"), prefixRow(), objectRow("b")];
  const rows = [objectRow("a"), prefixRow(), objectRow("b")];
  const cleanupActions: ObjectSelectionCleanupActions = {
    clearInspectorDetails: vi.fn<() => void>(),
    clearPreview: vi.fn<() => void>(),
    isPreviewOverlayOpen: vi.fn<() => boolean>(() => false),
  };
  const focusActions: ObjectSelectionFocusActions = {
    setFocusedRowId: vi.fn<(rowId: string | undefined) => void>(),
    setSelectionAnchorRowId: vi.fn<(rowId: string | undefined) => void>(),
  };
  const updateViewState = vi.fn<UpdateViewState>(options.updateViewState ?? (async () => true));
  const closeContextMenus = vi.fn<() => void>();
  const loadInspector = vi.fn<(key: string) => Promise<void>>(async () => undefined);
  const actions = createObjectSelectionActions({
    cleanupActions,
    closeContextMenus,
    focusActions,
    latestActiveTab: () => ("activeTab" in options ? options.activeTab : activeTab()),
    latestFocusedRowId: () => options.focusedRowId,
    latestRows: () => rows,
    latestSelectionAnchorRowId: () => options.selectionAnchorRowId,
    latestVisibleRows: () => visibleRows,
    loadInspector,
    updateViewState,
  });

  return {
    actions,
    cleanupActions,
    closeContextMenus,
    focusActions,
    loadInspector,
    updateViewState,
  };
}

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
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

export function objectRow(name: "a" | "b"): ObjectRow {
  return {
    id: `object:reports/${name}.txt`,
    type: "object",
    key: `reports/${name}.txt`,
    displayName: `${name}.txt`,
    size: 1,
  };
}

export function prefixRow(): ObjectRow {
  return {
    id: "prefix:reports/",
    type: "prefix",
    key: "reports/",
    displayName: "reports/",
  };
}

export function pointerModifiers(
  overrides: Partial<PointerSelectionModifiers> = {},
): PointerSelectionModifiers {
  return {
    shiftKey: false,
    toggleKey: false,
    ...overrides,
  };
}
