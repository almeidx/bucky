import { isBucketVersioningVisible } from "../../../../../../shared/modelIntegrity.js";
import type { ObjectRow } from "../../../../../../shared/types.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import { dialogSourceFromTab } from "../../../../state/dialogSourceFactories.js";
import type { ObjectDeleteActions, ObjectDeleteActionsOptions } from "./objectDeleteActionTypes.js";
import { createConfirmObjectDeleteAction } from "./objectDeleteConfirmActions.js";
import {
  confirmDeleteDialogState,
  objectDeleteRequestForRows,
  staleDeleteSelectionObjectPage,
} from "./objectDeleteState.js";
export type {
  ObjectDeleteActions,
  ObjectDeleteActionsOptions,
  ObjectDeleteApi,
} from "./objectDeleteActionTypes.js";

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
  latestInspector,
  latestSelection,
  setDialog,
  setObjectPage,
}: ObjectDeleteActionsOptions): ObjectDeleteActions["requestDelete"] {
  return async function requestDelete(rows?: ObjectRow[], source?: DialogSource): Promise<void> {
    const selection = latestSelection();
    const deletedRows = rows ?? selection.selectedRows;
    source ??= dialogSourceFromTab(selection.activeTab);
    if (!source) {
      return;
    }
    const request = objectDeleteRequestForRows(deletedRows);
    if (!request) {
      return;
    }
    const versioned =
      Boolean(latestInspector()?.versioningWarning) ||
      (await api
        .bucketVersioning(source.connectionId, source.bucket)
        .then(isBucketVersioningVisible)
        .catch(() => false));
    if (!isActiveDialogSource(latestActiveTab(), source)) {
      setObjectPage(staleDeleteSelectionObjectPage);
      return;
    }
    setDialog(confirmDeleteDialogState(source, request, versioned));
  };
}
