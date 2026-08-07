import type { RefObject } from "react";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BucketListActions } from "../buckets/useBucketListActions.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import type { LayoutActions } from "../../components/chrome/useLayoutActions.js";
import type { DiagnosticsActions } from "../../components/diagnostics/useDiagnosticsActions.js";
import type { RowSoftCeilingActions } from "../../components/dialogs/useRowSoftCeilingActions.js";
import type { RegionAdoptionPromptActions } from "../region-adoption/useRegionAdoptionActions.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";

export interface AppChromeActionsOptions {
  api: BuckyApi;
  browserRequests: Pick<BrowserRequestController, "bucketList">;
  refs: {
    tableRef: RefObject<HTMLDivElement | null>;
  };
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
