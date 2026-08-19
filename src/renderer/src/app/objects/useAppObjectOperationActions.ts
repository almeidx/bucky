import { useObjectDeleteActions } from "../../components/browser/object-actions/delete/useObjectDeleteActions.js";
import { useObjectCreationActions } from "../../components/browser/object-actions/create/useObjectCreationActions.js";
import { useObjectRenameActions } from "../../components/browser/object-actions/rename/useObjectRenameActions.js";
import { useMetadataActions } from "../../components/dialogs/useMetadataActions.js";
import { usePresignActions } from "../../components/dialogs/usePresignActions.js";
import { useTagActions } from "../../components/dialogs/useTagActions.js";
import {
  buildOperationMetadataOptions,
  buildOperationPresignOptions,
  buildOperationTagOptions,
} from "./appObjectDialogActionInputs.js";
import {
  buildOperationDeleteOptions,
  buildOperationRenameOptions,
} from "./appObjectMutationActionInputs.js";
import { createFolderSizeActionRunner } from "./folderSizeActionRunner.js";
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
  const { confirmCreateObject, openCreateObjectDialog } = useObjectCreationActions({
    activeTab: state.activeTab,
    api,
    closeContextMenus: contextMenuActions.closeContextMenus,
    dialog: state.dialog,
    latestActiveTab: snapshotActions.latestActiveTab,
    page: state.page,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  });
  const { confirmTags } = useTagActions(buildOperationTagOptions(options));
  const { confirmMetadata } = useMetadataActions(buildOperationMetadataOptions(options));
  const { confirmDelete, requestDelete } = useObjectDeleteActions(
    buildOperationDeleteOptions(options),
  );
  const { confirmRename, openRenameDialog } = useObjectRenameActions(
    buildOperationRenameOptions(options),
  );
  const { calculateFolderSize } = createFolderSizeActionRunner({
    activeTab: state.activeTab,
    api,
    latestActiveTab: snapshotActions.latestActiveTab,
    setObjectPage: setters.setObjectPage,
  });

  return {
    confirmCreateObject,
    confirmDelete,
    confirmMetadata,
    confirmPresign,
    confirmRename,
    confirmTags,
    openRenameDialog,
    openCreateObjectDialog,
    calculateFolderSize,
    requestDelete,
  };
}
