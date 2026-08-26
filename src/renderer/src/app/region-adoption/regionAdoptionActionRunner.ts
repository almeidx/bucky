import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { isSameRegionMismatchDialog } from "../../state/dialogSourceComparisons.js";
import {
  isStaleRegionAdoptionDialog,
  regionAdoptionRetryTarget,
  regionAdoptionSaveFailureObjectPage,
  staleRegionAdoptionObjectPage,
} from "./regionAdoptionState.js";

export function createRegionAdoptionConfirmationActions({
  api,
  latestDialog,
  applyConfigSnapshot,
  jumpPathFromTab,
  latestActiveTab,
  refreshPrefix,
  setDialog,
  setObjectPage,
}: RegionAdoptionActionRunnerOptions): RegionAdoptionConfirmationActions {
  const staleDialogOptions = {
    latestActiveTab,
    setDialog,
    setObjectPage,
  };

  async function confirmRegionAdoption(): Promise<void> {
    const regionDialog = latestDialog();
    if (regionDialog.kind !== "region-mismatch") {
      return;
    }
    setDialog((current) =>
      isSameRegionMismatchDialog(current, regionDialog)
        ? { ...current, error: undefined }
        : current,
    );
    let next: RendererSnapshot;
    try {
      next = await api.rememberBucketRegion(
        regionDialog.connectionId,
        regionDialog.bucket,
        regionDialog.correctRegion,
      );
    } catch (error) {
      if (closeStaleRegionMismatchDialog(regionDialog, staleDialogOptions)) {
        return;
      }
      const failure = userActionErrorMessage(error);
      setDialog((current) =>
        isSameRegionMismatchDialog(current, regionDialog)
          ? { ...current, error: failure }
          : current,
      );
      setObjectPage((current) => regionAdoptionSaveFailureObjectPage(current, failure));
      return;
    }
    applyConfigSnapshot(next);
    if (closeStaleRegionMismatchDialog(regionDialog, staleDialogOptions)) {
      return;
    }
    setDialog((current) =>
      isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current,
    );
    await retryAfterRegionAdoption({
      jumpPathFromTab,
      latestActiveTab,
      refreshPrefix,
      regionDialog,
      state: next.state,
    });
  }

  return { confirmRegionAdoption };
}

export interface RegionAdoptionRetryActionOptions {
  jumpPathFromTab(
    tab: BrowseTabState,
    path: string,
    options?: RegionAdoptionRetryOptions,
  ): Promise<void>;
  latestActiveTab(): BrowseTabState | undefined;
  refreshPrefix(tab: BrowseTabState, options?: RegionAdoptionRetryOptions): Promise<void>;
}

export async function retryAfterRegionAdoption({
  regionDialog,
  state,
  jumpPathFromTab,
  latestActiveTab,
  refreshPrefix,
}: RegionAdoptionRetryActionOptions & {
  regionDialog: RegionMismatchDialog;
  state: RendererSnapshot["state"];
}): Promise<void> {
  const retryTarget = regionAdoptionRetryTarget(regionDialog, latestActiveTab(), state);
  if (!retryTarget) {
    return;
  }
  const retryOptions = {
    feedbackTarget: regionDialog.feedbackTarget,
    regionAdoptionAttempted: true,
  };
  if (retryTarget.retryPath !== undefined) {
    await jumpPathFromTab(retryTarget.retryTab, retryTarget.retryPath, retryOptions);
    return;
  }
  await refreshPrefix(retryTarget.retryTab, retryOptions);
}

export interface RegionAdoptionStaleDialogOptions {
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function closeStaleRegionMismatchDialog(
  regionDialog: RegionMismatchDialog,
  { latestActiveTab, setDialog, setObjectPage }: RegionAdoptionStaleDialogOptions,
): boolean {
  if (!isStaleRegionAdoptionDialog(regionDialog, latestActiveTab())) {
    return false;
  }
  setDialog((current) =>
    isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current,
  );
  setObjectPage(staleRegionAdoptionObjectPage);
  return true;
}

export type RegionAdoptionApi = Pick<BuckyApi, "rememberBucketRegion">;

export interface RegionAdoptionRetryOptions {
  feedbackTarget?: "field" | "page";
  regionAdoptionAttempted?: boolean;
}

export interface RegionAdoptionConfirmationActions {
  confirmRegionAdoption(): Promise<void>;
}

export interface RegionAdoptionActionRunnerOptions {
  api: RegionAdoptionApi;
  latestDialog(): DialogState;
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
