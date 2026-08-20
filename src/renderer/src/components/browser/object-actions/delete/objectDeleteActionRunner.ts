import { isBucketVersioningVisible } from "../../../../../../shared/modelIntegrity.js";
import { isActiveDialogSource } from "../../../../state/dialogSourceActiveGuards.js";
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
  activeTab,
  api,
  inspector,
  latestActiveTab,
  selectedRows,
  setDialog,
  setObjectPage,
}: ObjectDeleteActionsOptions): ObjectDeleteActions["requestDelete"] {
  return async function requestDelete(
    rows = selectedRows,
    source = dialogSourceFromTab(activeTab),
  ): Promise<void> {
    if (!source) {
      return;
    }
    const request = objectDeleteRequestForRows(rows);
    if (!request) {
      return;
    }
    const versioned =
      Boolean(inspector?.versioningWarning) ||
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
