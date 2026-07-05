import type { BuckyApi } from "../../../preload/api.js";
import type { BucketListActions } from "./useBucketListActions.js";
import type { BrowserRequestController } from "./useBrowserRequestController.js";
import type { AppStoreLifecycle } from "./useAppStoreLifecycle.js";
import type { LayoutActions } from "../components/chrome/useLayoutActions.js";
import type { DiagnosticsActions } from "../components/diagnostics/useDiagnosticsActions.js";
import type { RowSoftCeilingActions } from "../components/dialogs/useRowSoftCeilingActions.js";
import type { RegionAdoptionPromptActions } from "./useRegionAdoptionActions.js";
import type { BucketListNotice } from "../state/bucketListStore.js";
import type { DialogStateUpdater } from "../state/dialogStore.js";

export interface AppChromeActionsOptions {
  api: BuckyApi;
  browserRequests: Pick<BrowserRequestController, "bucketList">;
  setters: Pick<AppStoreLifecycle, "setBuckets" | "setObjectPage"> & {
    setBucketListNotice(update: BucketListNotice | undefined): void;
    setDialog(update: DialogStateUpdater): void;
  };
  snapshotActions: Pick<
    AppStoreLifecycle,
    | "applyLayoutState"
    | "applyRowSoftCeilingSnapshot"
    | "applyVerboseLoggingSnapshot"
    | "latestActiveTab"
  >;
}

export interface AppChromeActions {
  bucketActions: BucketListActions;
  diagnosticsActions: DiagnosticsActions;
  layoutActions: LayoutActions;
  regionPromptActions: RegionAdoptionPromptActions;
  rowSoftCeilingActions: RowSoftCeilingActions;
}
