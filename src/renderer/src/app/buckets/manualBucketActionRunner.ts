import type {
  ManualBucketActionRunnerOptions,
  ManualBucketActions,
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
  function openManualBucketDialog(): void {
    const nextDialog = manualBucketDialogState(options.activeTab);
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
