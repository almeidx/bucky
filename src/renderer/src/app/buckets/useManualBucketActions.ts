import {
  createManualBucketActions,
  type ManualBucketActionRunnerOptions,
  type ManualBucketActions,
} from "./manualBucketActionRunner.js";

type ManualBucketActionsOptions = ManualBucketActionRunnerOptions;

export type { ManualBucketActions } from "./manualBucketActionRunner.js";

export function useManualBucketActions({
  activeTab,
  api,
  dialog,
  applyConfigSnapshot,
  chooseBucket,
  latestActiveTab,
  latestSnapshot,
  loadBucketsWithVisibleBucket,
  setBucketListNotice,
  setDialog,
  setObjectPage,
}: ManualBucketActionsOptions): ManualBucketActions {
  return createManualBucketActions({
    activeTab,
    api,
    applyConfigSnapshot,
    chooseBucket,
    dialog,
    latestActiveTab,
    latestSnapshot,
    loadBucketsWithVisibleBucket,
    setBucketListNotice,
    setDialog,
    setObjectPage,
  });
}
