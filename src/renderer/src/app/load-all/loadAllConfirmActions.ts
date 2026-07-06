import type { BrowseTabState } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../utils/appHelpers.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { staleLoadAllObjectPage } from "./loadAllStatusState.js";
import { runLoadAllRows } from "./loadAllRunner.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";

interface LoadAllConfirmActionOptions {
  dialog: DialogState;
  runnerDependencies: LoadAllRunnerDependencies;
  setDialog(update: DialogStateUpdater): void;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
}

export function createConfirmLoadAllAction({
  dialog,
  runnerDependencies,
  setDialog,
  updateViewState,
}: LoadAllConfirmActionOptions) {
  return async function confirmLoadAll(): Promise<void> {
    if (dialog.kind !== "load-all") {
      return;
    }
    const intent = dialog;
    setDialog({ kind: "none" });
    if (!isActiveDialogSource(runnerDependencies.latestActiveTab(), intent.source)) {
      showStaleLoadAllStatus(runnerDependencies);
      return;
    }
    const loaded = await runLoadAllRows(intent.source, runnerDependencies);
    if (loaded && intent.sort) {
      if (!isActiveDialogSource(runnerDependencies.latestActiveTab(), intent.source)) {
        showStaleLoadAllStatus(runnerDependencies);
        return;
      }
      await updateViewState({ sort: { ...intent.sort, complete: true } }, "Sort update failed");
    }
  };
}

function showStaleLoadAllStatus({ setObjectPage }: LoadAllRunnerDependencies): void {
  setObjectPage(staleLoadAllObjectPage);
}
