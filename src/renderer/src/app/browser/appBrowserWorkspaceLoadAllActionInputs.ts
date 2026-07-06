import type { DialogState } from "../../state/dialogStore.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { AppBrowserCoreActions } from "./useAppBrowserCoreActions.js";
import type { useLoadAllActions } from "../load-all/useLoadAllActions.js";

type LoadAllOptions = Parameters<typeof useLoadAllActions>[0];

export function buildWorkspaceLoadAllOptions(
  {
    api,
    browserRequests,
    bucketActions,
    rowSoftCeilingActions,
    setters,
    snapshotActions,
  }: AppBrowserActionsOptions,
  { viewStateActions }: AppBrowserCoreActions,
  dialog: DialogState,
  page: ObjectPageState,
  activeTab: BrowseTabState | undefined,
): LoadAllOptions {
  return {
    activeTab,
    api,
    dialog,
    page,
    loadAllRequests: browserRequests.loadAll,
    isRowSoftCeilingReached: rowSoftCeilingActions.isRowSoftCeilingReached,
    latestActiveTab: snapshotActions.latestActiveTab,
    openRowSoftCeilingDialog: rowSoftCeilingActions.openRowSoftCeilingDialog,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    updateViewState: viewStateActions.updateViewState,
    updateVisibleBucketStatus: bucketActions.updateVisibleBucketStatus,
  };
}
