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

export function createManualBucketActions(
  options: ManualBucketActionRunnerOptions,
): ManualBucketActions {
  function openManualBucketDialog(origin: ManualBucketDialogOrigin = "sidebar"): void {
    const nextDialog = manualBucketDialogState(options.activeTab, origin);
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
