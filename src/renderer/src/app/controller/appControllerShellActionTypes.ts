import type { AppShellActions } from "../../components/app/appShellPropTypes.js";
import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import type { WorkspaceTopBarActions } from "../../components/chrome/useWorkspaceTopBarActions.js";
import type { ContextMenuActions } from "../../components/menus/contextMenuActionRunner.js";
import type { ClipboardActions } from "../../commands/useClipboardActions.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import type { AppBucketActions } from "../buckets/useAppBucketActions.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";
import type { AppConnectionActions } from "../connections/useAppConnectionActions.js";
import type { AppObjectActions } from "../objects/appObjectActionTypes.js";
import type { AppTransferActions } from "../transfers/useAppTransferActions.js";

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
