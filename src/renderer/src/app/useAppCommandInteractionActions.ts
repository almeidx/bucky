import type { PaletteCommandActions } from "../commands/usePaletteCommandActions.js";
import { useBrowserViewModel } from "../components/browser/useBrowserViewModel.js";
import { useInputFocusActions } from "../shortcuts/useAppKeyboardShortcuts.js";
import { useRendererActiveTab } from "../state/rendererSnapshotStore.js";
import { useAppCommandSurfaceActions } from "./useAppCommandSurfaceActions.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";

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
  const { selectedRows } = useBrowserViewModel();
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
