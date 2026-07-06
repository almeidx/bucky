import type { useViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";

type ViewStateOptions = Parameters<typeof useViewStateActions>[0];

export function buildCoreViewStateOptions(
  { api, setters, snapshotActions }: AppBrowserActionsOptions,
  activeTab: BrowseTabState | undefined,
): ViewStateOptions {
  return {
    activeTab,
    api,
    applyTabState: snapshotActions.applyTabState,
    latestActiveTab: snapshotActions.latestActiveTab,
    setObjectPage: setters.setObjectPage,
  };
}
