import { vi } from "vitest";
import type { ObjectTableSortColumn } from "../browser/object-table/ObjectTable.js";
import type { BrowserPanelActions } from "../browser/shell/useBrowserPanelActions.js";
import type { InspectorPanelActions } from "../browser/details/useInspectorPanelActions.js";
import type { WorkspaceTopBarActions } from "../chrome/useWorkspaceTopBarActions.js";
import type { TransferActivityActions } from "../transfers/useTransferActivityActions.js";

export interface WorkspaceActions {
  browser: BrowserPanelActions;
  inspector: InspectorPanelActions;
  onDismissWarning: (key: string) => void;
  onToggleTransfers: () => void;
  topBar: WorkspaceTopBarActions;
  transferActivity: TransferActivityActions;
}

export function makeWorkspaceActions(): WorkspaceActions {
  return {
    browser: {
      onCancelPageList: vi.fn<BrowserPanelActions["onCancelPageList"]>(),
      onKeyDown: vi.fn<BrowserPanelActions["onKeyDown"]>(),
      onOpenRow: vi.fn<BrowserPanelActions["onOpenRow"]>(),
      onRefresh: vi.fn<BrowserPanelActions["onRefresh"]>(),
      onRetryNextPage: vi.fn<BrowserPanelActions["onRetryNextPage"]>(),
      onRowAuxClick: vi.fn<BrowserPanelActions["onRowAuxClick"]>(),
      onRowContextMenu: vi.fn<BrowserPanelActions["onRowContextMenu"]>(),
      onRowSelect: vi.fn<BrowserPanelActions["onRowSelect"]>(),
      onScroll: vi.fn<BrowserPanelActions["onScroll"]>(),
      onSort: vi.fn<(column: ObjectTableSortColumn) => Promise<void>>(async () => undefined),
      onWorkspaceContextMenu: vi.fn<BrowserPanelActions["onWorkspaceContextMenu"]>(),
    },
    inspector: {
      onCalculateSize: vi.fn<InspectorPanelActions["onCalculateSize"]>(),
      onCopyBucket: vi.fn<InspectorPanelActions["onCopyBucket"]>(),
      onCopyKeys: vi.fn<InspectorPanelActions["onCopyKeys"]>(),
      onCopyRawKey: vi.fn<InspectorPanelActions["onCopyRawKey"]>(),
      onCopyPublicUrl: vi.fn<InspectorPanelActions["onCopyPublicUrl"]>(),
      onCopyS3Uri: vi.fn<InspectorPanelActions["onCopyS3Uri"]>(),
      onCopyUris: vi.fn<InspectorPanelActions["onCopyUris"]>(),
      onDelete: vi.fn<InspectorPanelActions["onDelete"]>(),
      onDownload: vi.fn<InspectorPanelActions["onDownload"]>(),
      onMetadata: vi.fn<InspectorPanelActions["onMetadata"]>(),
      onPresign: vi.fn<InspectorPanelActions["onPresign"]>(),
      onPreview: vi.fn<InspectorPanelActions["onPreview"]>(),
      onRename: vi.fn<InspectorPanelActions["onRename"]>(),
      onRetryDetails: vi.fn<InspectorPanelActions["onRetryDetails"]>(),
      onTags: vi.fn<InspectorPanelActions["onTags"]>(),
    },
    onDismissWarning: vi.fn<(key: string) => void>(),
    onToggleTransfers: vi.fn<() => void>(),
    topBar: {
      creatingNewTab: false,
      onActivateTab: vi.fn<WorkspaceTopBarActions["onActivateTab"]>(),
      onCancelLoadAll: vi.fn<WorkspaceTopBarActions["onCancelLoadAll"]>(),
      onCloseTab: vi.fn<WorkspaceTopBarActions["onCloseTab"]>(),
      onCloseTabAuxClick: vi.fn<WorkspaceTopBarActions["onCloseTabAuxClick"]>(),
      onFilterTextChange: vi.fn<WorkspaceTopBarActions["onFilterTextChange"]>(),
      onNavigateHistory: vi.fn<WorkspaceTopBarActions["onNavigateHistory"]>(),
      onNavigateUp: vi.fn<WorkspaceTopBarActions["onNavigateUp"]>(),
      onNewFolder: vi.fn<WorkspaceTopBarActions["onNewFolder"]>(),
      onNewTextFile: vi.fn<WorkspaceTopBarActions["onNewTextFile"]>(),
      onNewTab: vi.fn<WorkspaceTopBarActions["onNewTab"]>(),
      onOpenDiagnostics: vi.fn<WorkspaceTopBarActions["onOpenDiagnostics"]>(),
      onPathSubmit: vi.fn<WorkspaceTopBarActions["onPathSubmit"]>(async () => undefined),
      onRefresh: vi.fn<WorkspaceTopBarActions["onRefresh"]>(),
      onRequestLoadAll: vi.fn<WorkspaceTopBarActions["onRequestLoadAll"]>(),
      onToggleInspector: vi.fn<WorkspaceTopBarActions["onToggleInspector"]>(),
      onToggleTransfers: vi.fn<WorkspaceTopBarActions["onToggleTransfers"]>(),
      onUpload: vi.fn<WorkspaceTopBarActions["onUpload"]>(),
    },
    transferActivity: {
      pendingActionKeys: new Set(),
      onCancel: vi.fn<TransferActivityActions["onCancel"]>(),
      onExportOperation: vi.fn<TransferActivityActions["onExportOperation"]>(),
      onCancelOperation: vi.fn<TransferActivityActions["onCancelOperation"]>(),
      onCopyPath: vi.fn<TransferActivityActions["onCopyPath"]>(),
      onOpen: vi.fn<TransferActivityActions["onOpen"]>(),
      onReveal: vi.fn<TransferActivityActions["onReveal"]>(),
      onRetry: vi.fn<TransferActivityActions["onRetry"]>(),
      onRetryOperation: vi.fn<TransferActivityActions["onRetryOperation"]>(),
    },
  };
}
