import { useInputFocusActions } from "../../hooks/shortcuts/useAppKeyboardShortcuts.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { useAppNativeMenuSurfaceCommands } from "../commands/useAppNativeMenuSurfaceCommands.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";
import { useAppKeyboardInteractionEffects } from "./useAppKeyboardInteractionEffects.js";

// Keyboard shortcuts and the native menu have to re-render when a transient
// surface opens: `useHotkeys` is enabled from that state, and the native menu
// pushes its enablement to the main process. Running them here rather than in
// `useAppController` keeps those subscriptions off the app root, where they
// would re-render the entire shell every time a dialog, palette or context menu
// opened. The component renders nothing; only its subscriptions matter.
export function AppInteractionEffects(options: AppInteractionEffectsOptions): null {
  const { api, commandActions, navigationActions, objectActions, objectSelection, refs } = options;
  const activeTab = useRendererActiveTab();
  const selectedRows = useSelectedObjectRows();
  const { focusPathInput } = useInputFocusActions({
    filterInputRef: refs.filterInputRef,
    pathInputRef: refs.pathInputRef,
  });

  useAppKeyboardInteractionEffects({
    commandActions,
    navigationActions,
    objectActions,
    objectSelection,
    refs,
  });

  useAppNativeMenuSurfaceCommands({
    api,
    activeTab,
    commandActions,
    focusPathInput,
    navigationActions,
    objectActions,
    objectSelection,
    selectedRows,
  });

  return null;
}
