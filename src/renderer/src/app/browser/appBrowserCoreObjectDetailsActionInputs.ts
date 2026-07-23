import type { useObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";

type ObjectDetailsOptions = Parameters<typeof useObjectDetailsActions>[0];

export function buildCoreObjectDetailsOptions(
  { api, browserRequests, bucketActions, setters, snapshotActions }: AppBrowserActionsOptions,
  activeTab: BrowseTabState | undefined,
): ObjectDetailsOptions {
  return {
    activeTab,
    api,
    latestActiveTab: snapshotActions.latestActiveTab,
    objectDetailsRequests: browserRequests.objectDetails,
    setDialog: setters.setDialog,
    setInspector: setters.setInspector,
    setObjectDetailsRequest: browserRequests.objectDetails.setObjectDetailsRequest,
    setObjectPage: setters.setObjectPage,
    setPreview: setters.setPreview,
    setPreviewRequest: setters.setPreviewRequest,
    updateVisibleBucketStatus: bucketActions.updateVisibleBucketStatus,
  };
}
