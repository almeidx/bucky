import { useEffect, useRef } from "react";
import type { PaletteCommandActions } from "../../commands/usePaletteCommandActions.js";
import type { BrowserHistoryMouseState } from "../../components/browser/navigation/browserHistoryMouseState.js";
import { createBrowserHistoryNavigationActions } from "../../components/browser/navigation/browserHistoryNavigationActions.js";
import { useInputFocusActions } from "../../hooks/shortcuts/useAppKeyboardShortcuts.js";
import { useSelectedObjectRows } from "../../state/objectSelectionStoreSelectors.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { useAppPaletteSurfaceActions } from "../commands/useAppPaletteSurfaceActions.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";

export function useAppInteractionEffects({
  cleanupActions,
  objectSelection,
  refs,
  navigationActions,
  commandActions,
  objectActions,
}: AppInteractionEffectsOptions): PaletteCommandActions {
  useAppHistoryInteractionEffects({
    cleanupActions,
    navigationActions,
  });

  const paletteActions = useAppCommandInteractionActions({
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
  "commandActions" | "navigationActions" | "objectActions" | "objectSelection" | "refs"
>;

function useAppCommandInteractionActions({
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

type AppHistoryInteractionEffectsOptions = Pick<
  AppInteractionEffectsOptions,
  "cleanupActions" | "navigationActions"
>;

function useAppHistoryInteractionEffects({
  cleanupActions,
  navigationActions,
}: AppHistoryInteractionEffectsOptions): void {
  useBrowserHistoryNavigation({
    cleanupActions,
    navigateHistory: navigationActions.navigateHistory,
  });
}

interface BrowserHistoryNavigationOptions {
  cleanupActions: {
    shouldIgnoreHistoryMouseNavigation(): boolean;
  };
  navigateHistory(direction: "back" | "forward"): void | Promise<void>;
}

function useBrowserHistoryNavigation({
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
