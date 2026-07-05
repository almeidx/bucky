import type { RefObject } from "react";
import type { BuckyApi } from "../../../preload/api.js";
import type { ClipboardActions } from "../commands/useClipboardActions.js";
import type { BrowserCleanupActions } from "../components/browser/useBrowserCleanupActions.js";
import type { BrowserNavigationActions } from "../components/browser/useBrowserNavigationActions.js";
import type { ObjectDeleteActions } from "../components/browser/useObjectDeleteActions.js";
import type { ObjectDetailsActions } from "../components/browser/useObjectDetailsActions.js";
import type { ObjectRenameActions } from "../components/browser/objectRenameActionTypes.js";
import type { ObjectSelectionController } from "../components/browser/useObjectSelectionController.js";
import type { LayoutActions } from "../components/chrome/useLayoutActions.js";
import type { ManualBucketActions } from "./useManualBucketActions.js";
import type { SidebarNavigationActions } from "../components/chrome/useSidebarNavigationActions.js";
import type { TabLifecycleActions } from "../components/chrome/useTabLifecycleActions.js";
import type { ConnectionCommandActions } from "./useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "./useConnectionEditorActions.js";
import type { ConnectionImportActions } from "./useConnectionImportActions.js";
import type { TransferActions } from "../components/transfers/useTransferActions.js";
import type { DirectJumpActions } from "./useDirectJumpActions.js";
import type { PrefixPageListActions } from "./prefixPageListTypes.js";

export interface AppInteractionEffectsOptions {
  api: BuckyApi;
  cleanupActions: Pick<BrowserCleanupActions, "shouldIgnoreHistoryMouseNavigation">;
  objectSelection: Pick<
    ObjectSelectionController,
    "clearSelectedRows" | "currentKeyboardRowIndex" | "selectAllLoaded"
  >;
  refs: {
    filterInputRef: RefObject<HTMLInputElement | null>;
    pathInputRef: RefObject<HTMLInputElement | null>;
    tableRef: RefObject<HTMLDivElement | null>;
  };
  navigationActions: {
    chooseBucket: SidebarNavigationActions["chooseBucket"];
    closeActiveTab: TabLifecycleActions["closeActiveTab"];
    jumpPath: DirectJumpActions["jumpPath"];
    navigateHistory: BrowserNavigationActions["navigateHistory"];
    navigateUp: BrowserNavigationActions["navigateUp"];
    openNewTab: TabLifecycleActions["openNewTab"];
    refreshPrefix: PrefixPageListActions["refreshPrefix"];
    selectConnection: SidebarNavigationActions["selectConnection"];
  };
  commandActions: {
    loadImportCandidates: ConnectionImportActions["loadImportCandidates"];
    openCommandPalette(): void;
    openConnectionEditor: ConnectionEditorActions["openConnectionEditor"];
    openManualBucketDialog: ManualBucketActions["openManualBucketDialog"];
    openNewConnectionDialog: ConnectionCommandActions["openNewConnectionDialog"];
    refreshBuckets: ConnectionCommandActions["refreshBuckets"];
    setDiagnosticsOpen: LayoutActions["setDiagnosticsOpen"];
    testConnectionFromEditor: ConnectionEditorActions["testConnectionFromEditor"];
    toggleInspector: LayoutActions["toggleInspector"];
    toggleTransferDrawer: LayoutActions["toggleTransferDrawer"];
  };
  objectActions: {
    copySelection: ClipboardActions["copySelection"];
    openMetadataDialog: ObjectDetailsActions["openMetadataDialog"];
    openPresignDialog: ObjectDetailsActions["openPresignDialog"];
    openRenameDialog: ObjectRenameActions["openRenameDialog"];
    openTagsDialog: ObjectDetailsActions["openTagsDialog"];
    previewObject: ObjectDetailsActions["previewObject"];
    requestDelete: ObjectDeleteActions["requestDelete"];
    requestDownload: TransferActions["requestDownload"];
    requestUpload: TransferActions["requestUpload"];
  };
  previewActions: {
    closePreviewOverlay: ObjectDetailsActions["closePreviewOverlay"];
  };
}
