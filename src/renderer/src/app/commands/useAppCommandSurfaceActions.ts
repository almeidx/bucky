import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import type { AppCommandSurfaceActionsOptions } from "./appCommandSurfaceActionTypes.js";
import { useAppNativeMenuSurfaceCommands } from "./useAppNativeMenuSurfaceCommands.js";
import { useAppPaletteSurfaceActions } from "./useAppPaletteSurfaceActions.js";

export function useAppCommandSurfaceActions({
  api,
  activeTab,
  commandActions,
  focusPathInput,
  navigationActions,
  objectActions,
  objectSelection,
  selectedRows,
}: AppCommandSurfaceActionsOptions): PaletteCommandActions {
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

  return useAppPaletteSurfaceActions({
    activeTab,
    commandActions,
    focusPathInput,
    navigationActions,
    objectActions,
    objectSelection,
    selectedRows,
  });
}
