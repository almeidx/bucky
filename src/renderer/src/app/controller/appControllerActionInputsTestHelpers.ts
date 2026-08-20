import type { BuckyApi } from "../../../../preload/api.js";
import type { AppControllerActionsOptions } from "./appControllerActionTypes.js";
import type { AppControllerSurfaceActions } from "./appControllerSurfaceActionTypes.js";
import type { AppControllerDomainActions } from "./useAppControllerDomainActions.js";
import type { AppControllerCoreActions } from "./useAppControllerCoreActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";

export function controllerOptions(): AppControllerActionsOptions {
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    browserRequests: {
      cleanup: { marker: "cleanup" },
    } as unknown as BrowserRequestController,
    refs: {
      filterInputRef: { current: null },
      pathInputRef: { current: null },
      tableRef: { current: null },
    },
    store: { marker: "store" } as unknown as AppStoreLifecycle,
  };
}

export function controllerCoreActions(): AppControllerCoreActions {
  return {
    browserActions: {
      marker: "browser-actions",
    } as unknown as AppControllerCoreActions["browserActions"],
    chromeActions: {
      marker: "chrome-actions",
    } as unknown as AppControllerCoreActions["chromeActions"],
    loadInitialSnapshot: async () => undefined,
  };
}

export function controllerDomainActions(): AppControllerDomainActions {
  return {
    bucketActions: {
      marker: "bucket-actions",
    } as unknown as AppControllerDomainActions["bucketActions"],
    clipboardActions: {
      marker: "clipboard-actions",
    } as unknown as AppControllerDomainActions["clipboardActions"],
    connectionActions: {
      marker: "connection-actions",
    } as unknown as AppControllerDomainActions["connectionActions"],
    contextMenuActions: {
      marker: "context-menu-actions",
    } as unknown as AppControllerDomainActions["contextMenuActions"],
    objectActions: {
      marker: "object-actions",
    } as unknown as AppControllerDomainActions["objectActions"],
    transferActions: {
      marker: "transfer-actions",
    } as unknown as AppControllerDomainActions["transferActions"],
  };
}

export function controllerSurfaceActions(): AppControllerSurfaceActions {
  return {
    interactionEffects: {
      marker: "interaction-effects",
    } as unknown as AppControllerSurfaceActions["interactionEffects"],
    paletteActions: {
      marker: "palette-actions",
    } as unknown as AppControllerSurfaceActions["paletteActions"],
    workspaceTopBarActions: {
      marker: "workspace-top-bar-actions",
    } as unknown as AppControllerSurfaceActions["workspaceTopBarActions"],
  };
}
