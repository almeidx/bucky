import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";
import type { AppControllerSurfaceActionsOptions } from "./appControllerSurfaceActionTypes.js";
import { buildSurfaceCommandActions } from "./appControllerSurfaceInteractionCommandInputs.js";
import { buildSurfaceNavigationActions } from "./appControllerSurfaceInteractionNavigationInputs.js";
import { buildSurfaceObjectInteractionActions } from "./appControllerSurfaceInteractionObjectInputs.js";

export function buildSurfaceInteractionEffectsOptions(
  options: AppControllerSurfaceActionsOptions,
): AppInteractionEffectsOptions {
  const { api, browserActions, cleanupActions, refs } = options;
  const objectInteractionActions = buildSurfaceObjectInteractionActions(options);

  return {
    api,
    cleanupActions,
    objectSelection: browserActions.objectSelection,
    refs,
    navigationActions: buildSurfaceNavigationActions(options),
    commandActions: buildSurfaceCommandActions(options),
    objectActions: objectInteractionActions.objectActions,
    previewActions: objectInteractionActions.previewActions,
  };
}
