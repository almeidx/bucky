import { isBucketVersioningVisible } from "../../../../../../shared/modelIntegrity.js";
import type { ObjectRow } from "../../../../../../shared/types.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import { isSameDeleteDialog } from "../../../../state/dialogObjectComparisons.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import { dialogSourceFromTab } from "../../../../state/dialogSourceFactories.js";
import type { ObjectDeleteActions, ObjectDeleteActionsOptions } from "./objectDeleteActionTypes.js";
import { createConfirmObjectDeleteAction } from "./objectDeleteConfirmActions.js";
import {
  confirmDeleteDialogState,
  closeMatchingDeleteDialog,
  objectDeleteRequestForRows,
  staleDeleteLocationObjectPage,
  updateDeleteDialogVersioning,
} from "./objectDeleteState.js";
export type {
  ObjectDeleteActions,
  ObjectDeleteActionsOptions,
  ObjectDeleteApi,
} from "./objectDeleteActionTypes.js";

let nextDeleteAttemptId = 0;

export function createObjectDeleteActions(
  options: ObjectDeleteActionsOptions,
): ObjectDeleteActions {
  return {
    confirmDelete: createConfirmObjectDeleteAction(options),
    requestDelete: createRequestObjectDeleteAction(options),
  };
}

export function createRequestObjectDeleteAction({
  api,
  latestActiveTab,
  latestDialog,
  latestSelection,
  setDialog,
  setObjectPage,
}: ObjectDeleteActionsOptions): ObjectDeleteActions["requestDelete"] {
  return async function requestDelete(rows?: ObjectRow[], source?: DialogSource): Promise<void> {
    const selection = latestSelection();
    const capturedRows = (rows ?? selection.selectedRows).map((row) => ({ ...row }));
    const capturedSource = source ? { ...source } : dialogSourceFromTab(selection.activeTab);
    if (!capturedSource) {
      return;
    }
    const request = objectDeleteRequestForRows(capturedRows);
    if (!request) {
      return;
    }
    const attemptId = ++nextDeleteAttemptId;
    setDialog(
      confirmDeleteDialogState(capturedSource, request, capturedRows, attemptId, "checking"),
    );
    let versioningStatus: "unknown" | "unversioned" | "versioned";
    try {
      const status = await api.bucketVersioning(capturedSource.connectionId, capturedSource.bucket);
      versioningStatus = isBucketVersioningVisible(status) ? "versioned" : "unversioned";
    } catch {
      versioningStatus = "unknown";
    }
    if (!isActiveDialogSource(latestActiveTab(), capturedSource)) {
      if (isSameDeleteDialog(latestDialog(), attemptId)) {
        setDialog((current) => closeMatchingDeleteDialog(current, attemptId));
        setObjectPage(staleDeleteLocationObjectPage);
      }
      return;
    }
    setDialog((current) => updateDeleteDialogVersioning(current, attemptId, versioningStatus));
  };
}
