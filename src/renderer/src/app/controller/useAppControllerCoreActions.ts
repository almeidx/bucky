import { buildCoreBrowserActionsOptions } from "./appControllerCoreBrowserActionInputs.js";
import { buildCoreChromeActionsOptions } from "./appControllerCoreChromeActionInputs.js";
import { buildCoreStartupSnapshotActionsOptions } from "./appControllerCoreStartupActionInputs.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";
import { useAppBrowserActions } from "../browser/useAppBrowserActions.js";
import type { AppBrowserActions } from "../browser/appBrowserActionTypes.js";
import { useAppChromeActions, type AppChromeActions } from "../chrome/useAppChromeActions.js";
import { useStartupSnapshotActions } from "../startup/useStartupSnapshotActions.js";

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
      refs,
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
