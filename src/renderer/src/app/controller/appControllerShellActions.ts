import { setDialog } from "../../state/dialogStore.js";
import { dismissWarning } from "../../state/transferActivityStore.js";
import {
  buildShellContextMenuActions,
  buildShellDiagnosticsActions,
  buildShellDialogActions,
  buildShellPaletteActions,
  buildShellPreviewActions,
  buildShellUploadHandlers,
  buildShellWorkspaceActions,
} from "./appControllerShellActionSections.js";
import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActionTypes.js";

export type { AppControllerShellActions, AppControllerShellActionsInput };

export function buildAppControllerShellActions(
  input: AppControllerShellActionsInput,
): AppControllerShellActions {
  return {
    contextMenus: buildShellContextMenuActions(input),
    dialogs: buildShellDialogActions(input),
    diagnostics: buildShellDiagnosticsActions(input),
    palette: buildShellPaletteActions(input),
    preview: buildShellPreviewActions(input),
    setDialog,
    sidebar: input.connectionActions.sidebarActions,
    uploadHandlers: buildShellUploadHandlers(input),
    warnings: { onDismiss: dismissWarning },
    workspace: buildShellWorkspaceActions(input),
  };
}
