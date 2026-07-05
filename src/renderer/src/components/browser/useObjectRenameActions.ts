import { createObjectRenameActionRunner } from "./objectRenameActionRunner.js";
import type { ObjectRenameActions, ObjectRenameActionsOptions } from "./objectRenameActionTypes.js";
import { useOptimisticRenameActions } from "./useOptimisticRenameActions.js";
import { useObjectRenameDialogActions } from "./useObjectRenameDialogActions.js";

export type {
  FocusUpdater,
  ObjectRenameActions,
  ObjectRenameActionsOptions,
} from "./objectRenameActionTypes.js";

export function useObjectRenameActions({
  activeTab,
  api,
  dialog,
  focusActions,
  page,
  selectedRows,
  applySnapshot,
  closeContextMenu,
  latestActiveTab,
  latestSnapshot,
  renamePreviewKey,
  setDialog,
  setInspector,
  setObjectPage,
}: ObjectRenameActionsOptions): ObjectRenameActions {
  const { applyOptimisticSingleObjectRename } = useOptimisticRenameActions({
    api,
    closeContextMenu,
    focusActions,
    page,
    applySnapshot,
    latestActiveTab,
    latestSnapshot,
    renamePreviewKey,
    setInspector,
    setObjectPage,
  });
  const { openRenameDialog } = useObjectRenameDialogActions({
    activeTab,
    selectedRows,
    setDialog,
  });
  const { confirmRename } = createObjectRenameActionRunner({
    api,
    dialog,
    applyOptimisticSingleObjectRename,
    latestActiveTab,
    setDialog,
    setObjectPage,
  });

  return { confirmRename, openRenameDialog };
}
