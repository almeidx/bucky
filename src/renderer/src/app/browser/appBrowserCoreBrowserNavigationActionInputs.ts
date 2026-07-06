import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { useBrowserNavigationActions } from "../../components/browser/navigation/useBrowserNavigationActions.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";

type BrowserNavigationOptions = Parameters<typeof useBrowserNavigationActions>[0];

export function buildCoreBrowserNavigationOptions(
  { api, browserRequests, bucketActions, setters, snapshotActions }: AppBrowserActionsOptions,
  { refreshPrefix }: Pick<PrefixPageListActions, "refreshPrefix">,
  { loadInspector }: Pick<ObjectDetailsActions, "loadInspector">,
  activeTab: BrowseTabState | undefined,
): BrowserNavigationOptions {
  return {
    activeTab,
    api,
    applySnapshot: snapshotActions.applySnapshot,
    cleanupActions: browserRequests.cleanup,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    loadBucketsWithVisibleBucket: bucketActions.loadBucketsWithVisibleBucket,
    loadInspector,
    refreshPrefix,
    setObjectPage: setters.setObjectPage,
  };
}
