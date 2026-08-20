import type { BuckyApi } from "../../../../preload/api.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import { type DialogStateUpdater, useDialogState } from "../../state/dialogStore.js";
import type { BrowserRequestController } from "../browser/useBrowserRequestController.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";
import {
  type BucketDeleteActions,
  type BucketDeleteActionsOptions,
  createBucketDeleteActions,
} from "./bucketDeleteActions.js";

interface AppBucketActionsOptions {
  api: BuckyApi;
  bucketListActions: {
    invalidateBucketListRequest(): void;
  };
  browserRequests: Pick<BrowserRequestController, "cleanup" | "focus">;
  contextMenuActions: {
    closeContextMenus(): void;
  };
  setters: Pick<AppStoreLifecycle, "setBuckets" | "setObjectPage" | "setPreview"> & {
    setBucketListNotice(update: BucketListNotice | undefined): void;
    setDialog(update: DialogStateUpdater): void;
  };
  snapshotActions: Pick<
    AppStoreLifecycle,
    "applyConfigSnapshot" | "applySnapshot" | "latestActiveTab" | "latestSnapshot"
  >;
}

export interface AppBucketActions {
  deleteActions: BucketDeleteActions;
}

export function useAppBucketActions({
  api,
  bucketListActions,
  browserRequests,
  contextMenuActions,
  setters,
  snapshotActions,
}: AppBucketActionsOptions): AppBucketActions {
  const dialog = useDialogState();
  const deleteActions = useBucketDeleteActions({
    api,
    dialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    applySnapshot: snapshotActions.applySnapshot,
    closeContextMenus: contextMenuActions.closeContextMenus,
    cleanupActions: browserRequests.cleanup,
    focusActions: browserRequests.focus,
    invalidateBucketListRequest: bucketListActions.invalidateBucketListRequest,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    setBucketListNotice: setters.setBucketListNotice,
    setBuckets: setters.setBuckets,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    setPreview: setters.setPreview,
  });

  return { deleteActions };
}

export type { BucketDeleteActions };

export function useBucketDeleteActions({
  api,
  dialog,
  applyConfigSnapshot,
  applySnapshot,
  closeContextMenus,
  cleanupActions,
  focusActions,
  invalidateBucketListRequest,
  latestActiveTab,
  latestSnapshot,
  setBucketListNotice,
  setBuckets,
  setDialog,
  setObjectPage,
  setPreview,
}: BucketDeleteActionsOptions): BucketDeleteActions {
  return createBucketDeleteActions({
    api,
    applyConfigSnapshot,
    applySnapshot,
    cleanupActions,
    closeContextMenus,
    dialog,
    focusActions,
    invalidateBucketListRequest,
    latestActiveTab,
    latestSnapshot,
    setBucketListNotice,
    setBuckets,
    setDialog,
    setObjectPage,
    setPreview,
  });
}
