import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  applyPresignSubmitFailure,
  applyPresignSubmitResult,
  closeStalePresignSubmitDialog,
  isPresignSubmitStale,
  planPresignSubmit,
  PRESIGN_SUBMIT_STALE_STATUS,
  presignSubmitFailureStatus,
} from "./objectDetailSubmitState.js";

export type PresignSubmitApi = Pick<BuckyApi, "presign">;

export interface PresignActions {
  confirmPresign(): Promise<void>;
}

export interface PresignActionRunnerOptions {
  api: PresignSubmitApi;
  latestActiveTab(): BrowseTabState | undefined;
  latestDialog(): DialogState;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createPresignActions({
  api,
  latestActiveTab,
  latestDialog,
  setDialog,
  setObjectPage,
}: PresignActionRunnerOptions): PresignActions {
  async function confirmPresign(): Promise<void> {
    const plan = planPresignSubmit(latestDialog(), latestActiveTab());
    if (plan.kind === "noop") {
      return;
    }
    if (plan.kind === "stale") {
      closeStalePresignDialog(plan.source);
      return;
    }
    try {
      const result = await api.presign(plan.request);
      if (closeStalePresignDialog(plan.context.source)) {
        return;
      }
      setDialog((current) => applyPresignSubmitResult(current, plan.context, result));
    } catch (error) {
      if (closeStalePresignDialog(plan.context.source)) {
        return;
      }
      const failure = presignSubmitFailureStatus(error);
      setDialog((current) => {
        const next = applyPresignSubmitFailure(current, plan.context);
        return next.kind === "presign" ? { ...next, error: failure } : next;
      });
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    }
  }

  function closeStalePresignDialog(source: DialogSource): boolean {
    if (!isPresignSubmitStale(source, latestActiveTab())) {
      return false;
    }
    setDialog((current) => closeStalePresignSubmitDialog(current, source));
    setObjectPage((current) => ({
      ...current,
      status: PRESIGN_SUBMIT_STALE_STATUS,
    }));
    return true;
  }

  return { confirmPresign };
}
