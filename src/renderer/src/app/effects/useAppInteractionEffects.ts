import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import { useAppCommandInteractionActions } from "../commands/useAppCommandInteractionActions.js";
import { useAppHistoryInteractionEffects } from "./useAppHistoryInteractionEffects.js";
import { useAppKeyboardInteractionEffects } from "./useAppKeyboardInteractionEffects.js";
import { useAppPreviewInteractionEffects } from "./useAppPreviewInteractionEffects.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";

export function useAppInteractionEffects({
  api,
  cleanupActions,
  objectSelection,
  refs,
  navigationActions,
  commandActions,
  objectActions,
  previewActions,
}: AppInteractionEffectsOptions): PaletteCommandActions {
  useAppKeyboardInteractionEffects({
    commandActions,
    navigationActions,
    objectActions,
    objectSelection,
    refs,
  });

  useAppHistoryInteractionEffects({
    cleanupActions,
    navigationActions,
  });

  const paletteActions = useAppCommandInteractionActions({
    api,
    commandActions,
    navigationActions,
    objectActions,
    objectSelection,
    refs,
  });

  useAppPreviewInteractionEffects({ previewActions });

  return paletteActions;
}
