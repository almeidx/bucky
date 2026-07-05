import {
  buildCoreBrowserActionsOptions,
  buildCoreChromeActionsOptions,
  buildCoreStartupSnapshotActionsOptions,
} from "./appControllerCoreActionInputs.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import { useAppBrowserActions } from "./useAppBrowserActions.js";
import type { AppBrowserActions } from "./appBrowserActionTypes.js";
import { useAppChromeActions, type AppChromeActions } from "./useAppChromeActions.js";
import { useStartupSnapshotActions } from "./useStartupSnapshotActions.js";

export interface AppControllerCoreActions {
  browserActions: AppBrowserActions;
  chromeActions: AppChromeActions;
  loadInitialSnapshot(): Promise<void>;
}

export function useAppControllerCoreActions({
  api,
  browserRequests,
  refs,
  store,
}: AppControllerCoreActionsOptions): AppControllerCoreActions {
  const options = { api, browserRequests, refs, store };
  const chromeActions = useAppChromeActions(
    buildCoreChromeActionsOptions({
      api,
      browserRequests,
      store,
    }),
  );
  const browserActions = useAppBrowserActions(
    buildCoreBrowserActionsOptions(options, chromeActions),
  );
  const { loadInitialSnapshot } = useStartupSnapshotActions(
    buildCoreStartupSnapshotActionsOptions(
      { api, browserRequests, store },
      chromeActions,
      browserActions,
    ),
  );

  return {
    browserActions,
    chromeActions,
    loadInitialSnapshot,
  };
}
