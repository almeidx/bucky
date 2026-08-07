import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";
import type { AppObjectActions } from "../objects/appObjectActionTypes.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";
import type { AppConnectionActions } from "../connections/useAppConnectionActions.js";
import type { AppTransferActions } from "../transfers/useAppTransferActions.js";

export function surfaceOptions(): AppControllerSurfaceActionsOptions {
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    browserActions: {
      browserNavigationActions: {
        navigateHistory: mockFn(),
        navigateUp: mockFn(),
      },
      directJumpActions: { jumpPath: mockAsyncFn() },
      loadAllActions: { requestLoadAll: mockFn() },
      objectDetailsActions: {
        closePreviewOverlay: mockFn(),
        openMetadataDialog: mockFn(),
        openPresignDialog: mockFn(),
        openTagsDialog: mockFn(),
        previewObject: mockFn(),
      },
      objectSelection: { marker: "object-selection" },
      prefixPageListActions: { refreshPrefix: mockAsyncFn() },
      sidebarNavigationActions: {
        chooseBucket: mockFn(),
        selectConnection: mockFn(),
      },
      tabLifecycleActions: {
        activateTab: mockFn(),
        closeActiveTab: mockFn(),
        closeTab: mockFn(),
        closeTabFromAuxClick: mockFn(),
        creatingNewTab: false,
        openNewTab: mockFn(),
      },
      tableViewStateActions: { updateFilterText: mockAsyncFn() },
    } as unknown as AppBrowserActions,
    chromeActions: {
      layoutActions: {
        setDiagnosticsOpen: mockAsyncFn(),
        toggleInspector: mockAsyncFn(),
        toggleTransferDrawer: mockAsyncFn(),
      },
    } as unknown as AppChromeActions,
    cleanupActions: {
      marker: "cleanup-actions",
    } as unknown as AppControllerSurfaceActionsOptions["cleanupActions"],
    clipboardActions: {
      copySelection: mockAsyncFn(),
    } as unknown as AppControllerSurfaceActionsOptions["clipboardActions"],
    connectionActions: {
      commandActions: {
        openNewConnectionDialog: mockFn(),
        refreshBuckets: mockAsyncFn(),
      },
      editorActions: {
        openConnectionEditor: mockFn(),
        testConnectionFromEditor: mockAsyncFn(),
      },
      importActions: { loadImportCandidates: mockAsyncFn() },
      manualBucketActions: { openManualBucketDialog: mockFn() },
    } as unknown as AppConnectionActions,
    objectActions: {
      openRenameDialog: mockFn(),
      calculateFolderSize: mockAsyncFn(),
      requestDelete: mockAsyncFn(),
    } as unknown as AppObjectActions,
    refs: {
      filterInputRef: { current: null },
      pathInputRef: { current: null },
      tableRef: { current: null },
    },
    transferActions: {
      requestDownload: mockAsyncFn(),
      requestUpload: mockAsyncFn(),
    } as unknown as AppTransferActions,
  };
}

function mockFn(): () => void {
  return vi.fn<() => void>();
}

function mockAsyncFn(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}
