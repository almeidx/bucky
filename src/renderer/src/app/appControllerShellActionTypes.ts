import type { AppShellActions } from "../components/app/appShellPropTypes.js";
import type { PaletteCommandActions } from "../commands/usePaletteCommandActions.js";
import type { WorkspaceTopBarActions } from "../components/chrome/useWorkspaceTopBarActions.js";
import type { ContextMenuActions } from "../components/menus/useContextMenuActions.js";
import type { ClipboardActions } from "../commands/useClipboardActions.js";
import type { AppBrowserActions } from "./appBrowserActionTypes.js";
import type { AppBucketActions } from "./useAppBucketActions.js";
import type { AppChromeActions } from "./useAppChromeActions.js";
import type { AppConnectionActions } from "./useAppConnectionActions.js";
import type { AppObjectActions } from "./appObjectActionTypes.js";
import type { AppTransferActions } from "./useAppTransferActions.js";

export type AppControllerShellActions = AppShellActions;

export interface AppControllerShellActionsInput {
  browserActions: AppBrowserActions;
  bucketActions: AppBucketActions;
  chromeActions: AppChromeActions;
  clipboardActions: ClipboardActions;
  connectionActions: AppConnectionActions;
  contextMenuActions: ContextMenuActions;
  objectActions: AppObjectActions;
  paletteActions: PaletteCommandActions;
  transferActions: AppTransferActions;
  workspaceTopBarActions: WorkspaceTopBarActions;
}
