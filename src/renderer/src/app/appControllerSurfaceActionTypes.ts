import type { BuckyApi } from "../../../preload/api.js";
import type { ClipboardActions } from "../commands/useClipboardActions.js";
import type { PaletteCommandActions } from "../commands/usePaletteCommandActions.js";
import type { WorkspaceTopBarActions } from "../components/chrome/useWorkspaceTopBarActions.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";
import type { AppBrowserActions } from "./appBrowserActionTypes.js";
import type { AppChromeActions } from "./useAppChromeActions.js";
import type { AppConnectionActions } from "./useAppConnectionActions.js";
import type { AppObjectActions } from "./appObjectActionTypes.js";
import type { AppTransferActions } from "./useAppTransferActions.js";

export interface AppControllerSurfaceActionsOptions {
  api: BuckyApi;
  browserActions: AppBrowserActions;
  chromeActions: AppChromeActions;
  cleanupActions: AppInteractionEffectsOptions["cleanupActions"];
  clipboardActions: ClipboardActions;
  connectionActions: AppConnectionActions;
  objectActions: AppObjectActions;
  refs: AppInteractionEffectsOptions["refs"];
  transferActions: AppTransferActions;
}

export interface AppControllerSurfaceActions {
  paletteActions: PaletteCommandActions;
  workspaceTopBarActions: WorkspaceTopBarActions;
}
