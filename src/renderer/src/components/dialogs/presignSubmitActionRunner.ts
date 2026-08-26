import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  applyPresignSubmitFailure,
  applyPresignSubmitResult,
  beginPresignSubmit,
  closeStalePresignSubmitDialog,
  isPresignSubmitStale,
  planPresignSubmit,
  PRESIGN_SUBMIT_STALE_STATUS,
  presignSubmitFailureStatus,
  presignSubmitContextOwnsDialog,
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

let latestPresignRequestRevision = 0;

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
    const context = { ...plan.identity, requestRevision: ++latestPresignRequestRevision };
    setDialog((current) => beginPresignSubmit(current, context));
    if (!presignSubmitContextOwnsDialog(latestDialog(), context)) {
      return;
    }
    try {
      const result = await api.presign(plan.request);
      if (closeStalePresignDialog(context.source)) {
        return;
      }
      setDialog((current) => applyPresignSubmitResult(current, context, result));
    } catch (error) {
      if (closeStalePresignDialog(context.source)) {
        return;
      }
      if (!presignSubmitContextOwnsDialog(latestDialog(), context)) {
        return;
      }
      const failure = presignSubmitFailureStatus(error);
      setDialog((current) => {
        const next = applyPresignSubmitFailure(current, context);
        return presignSubmitContextOwnsDialog(next, context) ? { ...next, error: failure } : next;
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
