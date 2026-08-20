import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type {
  DialogState,
  DialogStateUpdater,
  MetadataDialogState,
} from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  closeCompletedMetadataSubmitDialog,
  closeStaleMetadataSubmitDialog,
  isMetadataSubmitStale,
  METADATA_SUBMIT_STALE_STATUS,
  metadataSubmitFailureStatus,
  planMetadataSubmit,
} from "./objectDetailSubmitState.js";

export type MetadataSubmitApi = Pick<BuckyApi, "startMetadataRewrite">;

export interface MetadataActions {
  confirmMetadata(): Promise<void>;
}

export interface MetadataActionRunnerOptions {
  api: MetadataSubmitApi;
  latestActiveTab(): BrowseTabState | undefined;
  latestDialog(): DialogState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createMetadataActions({
  api,
  latestActiveTab,
  latestDialog,
  setDialog,
  setObjectPage,
}: MetadataActionRunnerOptions): MetadataActions {
  async function confirmMetadata(): Promise<void> {
    const plan = planMetadataSubmit(latestDialog(), latestActiveTab());
    if (plan.kind === "noop") {
      return;
    }
    if (plan.kind === "stale") {
      closeStaleMetadataDialog(plan.dialog);
      return;
    }
    try {
      await api.startMetadataRewrite(plan.request);
      setDialog((current) => closeCompletedMetadataSubmitDialog(current, plan.dialog));
    } catch (error) {
      if (closeStaleMetadataDialog(plan.dialog)) {
        return;
      }
      const failure = metadataSubmitFailureStatus(error);
      setDialog((current) =>
        current.kind === "metadata" ? { ...current, error: failure } : current,
      );
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    }
  }

  function closeStaleMetadataDialog(metadataDialog: MetadataDialogState): boolean {
    if (!isMetadataSubmitStale(metadataDialog, latestActiveTab())) {
      return false;
    }
    setDialog((current) => closeStaleMetadataSubmitDialog(current, metadataDialog));
    setObjectPage((current) => ({
      ...current,
      status: METADATA_SUBMIT_STALE_STATUS,
    }));
    return true;
  }

  return { confirmMetadata };
}
