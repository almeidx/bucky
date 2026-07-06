import { useWorkspaceTopBarActions } from "../../components/chrome/useWorkspaceTopBarActions.js";
import { buildSurfaceInteractionEffectsOptions } from "./appControllerSurfaceInteractionActionInputs.js";
import { buildSurfaceWorkspaceTopBarActionsOptions } from "./appControllerSurfaceTopBarActionInputs.js";
import type {
  AppControllerSurfaceActions,
  AppControllerSurfaceActionsOptions,
} from "./appControllerSurfaceActionTypes.js";
import { useAppInteractionEffects } from "../effects/useAppInteractionEffects.js";

export function useAppControllerSurfaceActions({
  api,
  browserActions,
  chromeActions,
  cleanupActions,
  clipboardActions,
  connectionActions,
  objectActions,
  refs,
  transferActions,
}: AppControllerSurfaceActionsOptions): AppControllerSurfaceActions {
  const options = {
    api,
    browserActions,
    chromeActions,
    cleanupActions,
    clipboardActions,
    connectionActions,
    objectActions,
    refs,
    transferActions,
  };

  const workspaceTopBarActions = useWorkspaceTopBarActions(
    buildSurfaceWorkspaceTopBarActionsOptions(options),
  );

  const paletteActions = useAppInteractionEffects(buildSurfaceInteractionEffectsOptions(options));

  return { paletteActions, workspaceTopBarActions };
}
