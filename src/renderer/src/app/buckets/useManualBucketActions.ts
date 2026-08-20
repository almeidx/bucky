import type {
  ManualBucketActionRunnerOptions,
  ManualBucketActions,
  ManualBucketDialogOrigin,
} from "./manualBucketActionTypes.js";
import { createSaveManualBucketAction } from "./manualBucketSaveAction.js";
import { manualBucketDialogState } from "./manualBucketState.js";
export type {
  ManualBucketActionRunnerOptions,
  ManualBucketActions,
  ManualBucketApi,
} from "./manualBucketActionTypes.js";

type ManualBucketActionsOptions = ManualBucketActionRunnerOptions;

export function useManualBucketActions({
  api,
  latestDialog,
  applyConfigSnapshot,
  chooseBucket,
  latestActiveTab,
  latestSnapshot,
  loadBucketsWithVisibleBucket,
  setBucketListNotice,
  setDialog,
  setObjectPage,
}: ManualBucketActionsOptions): ManualBucketActions {
  return createManualBucketActions({
    api,
    applyConfigSnapshot,
    chooseBucket,
    latestDialog,
    latestActiveTab,
    latestSnapshot,
    loadBucketsWithVisibleBucket,
    setBucketListNotice,
    setDialog,
    setObjectPage,
  });
}

export function createManualBucketActions(
  options: ManualBucketActionRunnerOptions,
): ManualBucketActions {
  function openManualBucketDialog(origin: ManualBucketDialogOrigin = "sidebar"): void {
    const nextDialog = manualBucketDialogState(options.latestActiveTab(), origin);
    if (!nextDialog) {
      return;
    }
    options.setDialog(nextDialog);
  }

  return {
    openManualBucketDialog,
    saveManualBucket: createSaveManualBucketAction(options),
  };
}
