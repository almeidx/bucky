import type { BuckyApi } from "../../../../../../preload/api.js";
import type { BrowseTabState, ObjectRow, RenamePlan } from "../../../../../../shared/types.js";
import { isSameRenameDialogAttempt } from "../../../../state/dialogObjectComparisons.js";
import type {
  DialogState,
  DialogStateUpdater,
  RenameDialogState,
} from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  batchRenamePlanForDialog,
  isRenameDisabled,
} from "../../../dialogs/renameDialogSubmitState.js";
import {
  singleObjectRenamePlan,
  singleObjectRenameRow,
} from "../../../dialogs/singleObjectRenameState.js";
import {
  closeMatchingRenameDialog,
  closeStaleRenameDialog,
  renameStartFailedStatus,
} from "./objectRenameDialogLifecycleState.js";
import type { OptimisticRenameActions } from "./optimisticRenameActionRunner.js";

export type ObjectRenameApi = Pick<BuckyApi, "startRename">;

export interface ObjectRenameConfirmationActions {
  confirmRename(attempt?: RenameDialogState): Promise<void>;
}

export interface ObjectRenameActionRunnerOptions {
  api: ObjectRenameApi;
  latestDialog(): DialogState;
  applyOptimisticSingleObjectRename: OptimisticRenameActions["applyOptimisticSingleObjectRename"];
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createObjectRenameActionRunner({
  api,
  latestDialog,
  applyOptimisticSingleObjectRename,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: ObjectRenameActionRunnerOptions): ObjectRenameConfirmationActions {
  const pendingDialogs = new WeakSet<RenameDialogState>();

  async function confirmRename(attempt?: RenameDialogState): Promise<void> {
    const currentDialog = latestDialog();
    const dialog = attempt ?? (currentDialog.kind === "rename" ? currentDialog : undefined);
    if (
      !dialog ||
      pendingDialogs.has(dialog) ||
      (currentDialog.kind === "rename" && pendingDialogs.has(currentDialog)) ||
      !isSameRenameDialogAttempt(currentDialog, dialog)
    ) {
      return;
    }
    if (closeStaleRenameDialog({ dialog, latestActiveTab, setDialog, setObjectPage })) {
      return;
    }
    if (isRenameDisabled(dialog)) {
      return;
    }
    const ownedAttempt = { ...dialog, requestRevision: crypto.randomUUID() };
    setDialog((current) => (isSameRenameDialogAttempt(current, dialog) ? ownedAttempt : current));
    if (!isSameRenameDialogAttempt(latestDialog(), ownedAttempt)) {
      return;
    }
    pendingDialogs.add(dialog);
    pendingDialogs.add(ownedAttempt);
    const { plan, singleObject } = objectRenamePlanForDialog(ownedAttempt);
    try {
      await api.startRename(ownedAttempt.source.connectionId, plan);
      if (singleObject) {
        await applyOptimisticSingleObjectRename(dialog, singleObject, plan);
      }
      closeMatchingRenameDialog(ownedAttempt, setDialog);
    } catch (error) {
      if (
        closeStaleRenameDialog({
          dialog: ownedAttempt,
          latestActiveTab,
          setDialog,
          setObjectPage,
        })
      ) {
        return;
      }
      if (!isSameRenameDialogAttempt(latestDialog(), ownedAttempt)) {
        return;
      }
      const failure = renameStartFailedStatus(ownedAttempt, error);
      setDialog((current) =>
        isSameRenameDialogAttempt(current, ownedAttempt)
          ? renameAttemptFailureState(current, failure)
          : current,
      );
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    } finally {
      pendingDialogs.delete(dialog);
      pendingDialogs.delete(ownedAttempt);
    }
  }

  return { confirmRename };
}

function renameAttemptFailureState(dialog: RenameDialogState, error: string): RenameDialogState {
  const { requestRevision: _requestRevision, ...rest } = dialog;
  return { ...rest, error };
}

export interface ObjectRenamePlanResult {
  plan: RenamePlan;
  singleObject?: ObjectRow;
}

export function objectRenamePlanForDialog(dialog: RenameDialogState): ObjectRenamePlanResult {
  const singleObject = singleObjectRenameRow(dialog);
  return {
    singleObject,
    plan:
      (singleObject ? singleObjectRenamePlan(dialog, singleObject) : undefined) ??
      batchRenamePlanForDialog(dialog),
  };
}
