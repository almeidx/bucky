import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type RegionAdoptionApi = Pick<BuckyApi, "rememberBucketRegion">;

export interface RegionAdoptionRetryOptions {
  regionAdoptionAttempted?: boolean;
}

export interface RegionAdoptionConfirmationActions {
  confirmRegionAdoption(): Promise<void>;
}

export interface RegionAdoptionActionRunnerOptions {
  api: RegionAdoptionApi;
  dialog: DialogState;
  applyConfigSnapshot(next: RendererSnapshot): void;
  jumpPathFromTab(
    tab: BrowseTabState,
    path: string,
    options?: RegionAdoptionRetryOptions,
  ): Promise<void>;
  latestActiveTab(): BrowseTabState | undefined;
  refreshPrefix(tab: BrowseTabState, options?: RegionAdoptionRetryOptions): Promise<void>;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type RegionMismatchDialog = Extract<DialogState, { kind: "region-mismatch" }>;
