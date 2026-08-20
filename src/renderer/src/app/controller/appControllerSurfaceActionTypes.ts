import type { BuckyApi } from "../../../../preload/api.js";
import type { ClipboardActions } from "../../commands/useClipboardActions.js";
import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import type { WorkspaceTopBarActions } from "../../components/chrome/useWorkspaceTopBarActions.js";
import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import type { AppChromeActions } from "../chrome/useAppChromeActions.js";
import type { AppConnectionActions } from "../connections/useAppConnectionActions.js";
import type { AppObjectActions } from "../objects/appObjectActionTypes.js";
import type { AppTransferActions } from "../transfers/useAppTransferActions.js";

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
  interactionEffects: AppInteractionEffectsOptions;
  paletteActions: PaletteCommandActions;
  workspaceTopBarActions: WorkspaceTopBarActions;
}
