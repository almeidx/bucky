import {
  createBucketDeleteActions,
  type BucketDeleteActions,
  type BucketDeleteActionsOptions,
} from "./bucketDeleteActions.js";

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
