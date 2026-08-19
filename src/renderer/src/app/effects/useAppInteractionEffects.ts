import { useEffect, useRef } from "react";
import { type PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import { type BrowserHistoryMouseState } from "../../components/browser/navigation/browserHistoryMouseState.js";
import { createBrowserHistoryNavigationActions } from "../../components/browser/navigation/browserHistoryNavigationActions.js";
import { useInputFocusActions } from "../../hooks/shortcuts/useAppKeyboardShortcuts.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { type AppCommandSurfaceActionsOptions } from "../commands/appCommandSurfaceActionTypes.js";
import { useAppNativeMenuSurfaceCommands } from "../commands/useAppNativeMenuSurfaceCommands.js";
import { useAppPaletteSurfaceActions } from "../commands/useAppPaletteSurfaceActions.js";
import { type AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";
import { useAppKeyboardInteractionEffects } from "./useAppKeyboardInteractionEffects.js";

export function useAppInteractionEffects({
  api,
  cleanupActions,
  objectSelection,
  refs,
  navigationActions,
  commandActions,
  objectActions,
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

  return paletteActions;
}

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

type AppHistoryInteractionEffectsOptions = Pick<
  AppInteractionEffectsOptions,
  "cleanupActions" | "navigationActions"
>;

export function useAppHistoryInteractionEffects({
  cleanupActions,
  navigationActions,
}: AppHistoryInteractionEffectsOptions): void {
  useBrowserHistoryNavigation({
    cleanupActions,
    navigateHistory: navigationActions.navigateHistory,
  });
}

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

interface BrowserHistoryNavigationOptions {
  cleanupActions: {
    shouldIgnoreHistoryMouseNavigation(): boolean;
  };
  navigateHistory(direction: "back" | "forward"): void | Promise<void>;
}

export function useBrowserHistoryNavigation({
  cleanupActions,
  navigateHistory,
}: BrowserHistoryNavigationOptions): void {
  const historyMouseStateRef = useRef<BrowserHistoryMouseState>({});

  useEffect(() => {
    const { navigateFromMouseButton, suppressNativeHistoryNavigation } =
      createBrowserHistoryNavigationActions({
        cleanupActions,
        getHistoryMouseState: () => historyMouseStateRef.current,
        navigateHistory,
        setHistoryMouseState: (state) => {
          historyMouseStateRef.current = state;
        },
      });
    window.addEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
    window.addEventListener("mouseup", navigateFromMouseButton, { capture: true });
    window.addEventListener("auxclick", navigateFromMouseButton, { capture: true });
    return () => {
      window.removeEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
      window.removeEventListener("mouseup", navigateFromMouseButton, { capture: true });
      window.removeEventListener("auxclick", navigateFromMouseButton, { capture: true });
    };
  }, [cleanupActions, navigateHistory]);
}
