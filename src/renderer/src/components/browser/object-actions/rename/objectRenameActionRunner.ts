import type { BuckyApi } from "../../../../../../preload/api.js";
import type { BrowseTabState } from "../../../../../../shared/types.js";
import { isRenameDisabled } from "../../../dialogs/renameDialogSubmitState.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  closeMatchingRenameDialog,
  closeStaleRenameDialog,
  renameStartFailedStatus,
} from "./objectRenameDialogLifecycleState.js";
import { objectRenamePlanForDialog } from "./objectRenamePlanState.js";
import type { OptimisticRenameActions } from "./optimisticRenameActionRunner.js";

export type ObjectRenameApi = Pick<BuckyApi, "startRename">;

export interface ObjectRenameConfirmationActions {
  confirmRename(): Promise<void>;
}

export interface ObjectRenameActionRunnerOptions {
  api: ObjectRenameApi;
  dialog: DialogState;
  applyOptimisticSingleObjectRename: OptimisticRenameActions["applyOptimisticSingleObjectRename"];
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createObjectRenameActionRunner({
  api,
  dialog,
  applyOptimisticSingleObjectRename,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: ObjectRenameActionRunnerOptions): ObjectRenameConfirmationActions {
  async function confirmRename(): Promise<void> {
    if (dialog.kind !== "rename") {
      return;
    }
    if (closeStaleRenameDialog({ dialog, latestActiveTab, setDialog, setObjectPage })) {
      return;
    }
    if (isRenameDisabled(dialog)) {
      return;
    }
    const { plan, singleObject } = objectRenamePlanForDialog(dialog);
    try {
      await api.startRename(dialog.source.connectionId, plan);
      if (singleObject) {
        await applyOptimisticSingleObjectRename(dialog, singleObject, plan);
      }
      closeMatchingRenameDialog(dialog, setDialog);
    } catch (error) {
      if (closeStaleRenameDialog({ dialog, latestActiveTab, setDialog, setObjectPage })) {
        return;
      }
      const failure = renameStartFailedStatus(dialog.operation, error);
      setDialog((current) =>
        current.kind === "rename" ? { ...current, error: failure } : current,
      );
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    }
  }

  return { confirmRename };
}
