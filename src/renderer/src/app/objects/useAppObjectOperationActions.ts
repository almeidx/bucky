import { useObjectDeleteActions } from "../../components/browser/object-actions/delete/useObjectDeleteActions.js";
import { useObjectRenameActions } from "../../components/browser/object-actions/rename/useObjectRenameActions.js";
import { useMetadataActions } from "../../components/dialogs/useMetadataActions.js";
import { usePresignActions } from "../../components/dialogs/usePresignActions.js";
import { formatBytes, formatCount } from "../../../../shared/model.js";
import type { ObjectRow } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../utils/appHelpers.js";
import { useTagActions } from "../../components/dialogs/useTagActions.js";
import {
  buildOperationDeleteOptions,
  buildOperationMetadataOptions,
  buildOperationPresignOptions,
  buildOperationRenameOptions,
  buildOperationTagOptions,
} from "./appObjectOperationActionInputs.js";
import type {
  AppObjectOperationActions,
  AppObjectOperationActionsOptions,
} from "./appObjectOperationActionTypes.js";

export type {
  AppObjectOperationActions,
  AppObjectOperationActionsOptions,
  ObjectListFocusActions,
} from "./appObjectOperationActionTypes.js";

export function useAppObjectOperationActions({
  api,
  contextMenuActions,
  focusActions,
  objectDetailsActions,
  setters,
  snapshotActions,
  state,
}: AppObjectOperationActionsOptions): AppObjectOperationActions {
  const options = {
    api,
    contextMenuActions,
    focusActions,
    objectDetailsActions,
    setters,
    snapshotActions,
    state,
  };
  const { confirmPresign } = usePresignActions(buildOperationPresignOptions(options));
  const { confirmTags } = useTagActions(buildOperationTagOptions(options));
  const { confirmMetadata } = useMetadataActions(buildOperationMetadataOptions(options));
  const { confirmDelete, requestDelete } = useObjectDeleteActions(
    buildOperationDeleteOptions(options),
  );
  const { confirmRename, openRenameDialog } = useObjectRenameActions(
    buildOperationRenameOptions(options),
  );

  async function calculateFolderSize(row: ObjectRow) {
    if (!state.activeTab?.connectionId || !state.activeTab.bucket || row.type !== "prefix") {
      return;
    }
    const label = row.displayName || row.key;
    setters.setObjectPage((page) => ({ ...page, status: `Calculating size for ${label}...` }));
    try {
      const result = await api.calculateFolderSize({
        connectionId: state.activeTab.connectionId,
        bucket: state.activeTab.bucket,
        prefix: row.key,
      });
      setters.setObjectPage((page) => ({
        ...page,
        status: `${label}: ${formatBytes(result.totalBytes)} across ${formatCount(result.objectCount)} objects.`,
      }));
    } catch (error) {
      setters.setObjectPage((page) => ({
        ...page,
        status: `Calculate folder size failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  return {
    confirmDelete,
    confirmMetadata,
    confirmPresign,
    confirmRename,
    confirmTags,
    openRenameDialog,
    calculateFolderSize,
    requestDelete,
  };
}
