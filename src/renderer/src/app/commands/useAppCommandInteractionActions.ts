import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import { useInputFocusActions } from "../../hooks/shortcuts/useAppKeyboardShortcuts.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { useAppCommandSurfaceActions } from "./useAppCommandSurfaceActions.js";
import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";

type AppCommandInteractionActionsOptions = Pick<
  AppInteractionEffectsOptions,
  "api" | "commandActions" | "navigationActions" | "objectActions" | "objectSelection" | "refs"
>;

export function useAppCommandInteractionActions({
  api,
  commandActions,
  navigationActions,
  objectActions,
  objectSelection,
  refs,
}: AppCommandInteractionActionsOptions): PaletteCommandActions {
  const activeTab = useRendererActiveTab();
  const selectedRows = useSelectedObjectRows();
  const { focusPathInput } = useInputFocusActions({
    filterInputRef: refs.filterInputRef,
    pathInputRef: refs.pathInputRef,
  });

  return useAppCommandSurfaceActions({
    api,
    commandActions,
    activeTab,
    focusPathInput,
    navigationActions,
    objectActions,
    objectSelection,
    selectedRows,
  });
}
