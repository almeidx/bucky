import type { BuckyApi } from "../../../../../../preload/api.js";
import { buildRenamePlan } from "../../../../../../shared/modelRenamePlan.js";
import type { BrowseTabState, ObjectRow, RenamePlan } from "../../../../../../shared/types.js";
import type {
  DialogState,
  DialogStateUpdater,
  RenameDialogState,
} from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import { isRenameDisabled } from "../../../dialogs/renameDialogSubmitState.js";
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
  confirmRename(): Promise<void>;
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

  async function confirmRename(): Promise<void> {
    const dialog = latestDialog();
    if (dialog.kind !== "rename" || pendingDialogs.has(dialog)) {
      return;
    }
    if (closeStaleRenameDialog({ dialog, latestActiveTab, setDialog, setObjectPage })) {
      return;
    }
    if (isRenameDisabled(dialog)) {
      return;
    }
    const { plan, singleObject } = objectRenamePlanForDialog(dialog);
    pendingDialogs.add(dialog);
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
      setDialog((current) => (current === dialog ? { ...current, error: failure } : current));
      setObjectPage((current) => ({
        ...current,
        status: failure,
      }));
    } finally {
      pendingDialogs.delete(dialog);
    }
  }

  return { confirmRename };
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
      buildRenamePlan({
        sourceBucket: dialog.source.bucket,
        destinationBucket: dialog.destinationBucket || dialog.source.bucket,
        sourcePrefix: dialog.rows.some((row) => row.type === "prefix")
          ? dialog.rows.find((row) => row.type === "prefix")?.key
          : undefined,
        currentPrefix: dialog.source.prefix,
        destinationPrefix: dialog.destinationPrefix,
        operation: dialog.operation,
        remoteConflictPolicy: dialog.remoteConflictPolicy,
        rows: dialog.rows,
      }),
  };
}
