import type { AppConnectionActionBuilderOptions } from "./appConnectionActionTypes.js";
import type { useManualBucketActions } from "../buckets/useManualBucketActions.js";

type ManualBucketOptions = Parameters<typeof useManualBucketActions>[0];

export function buildConnectionManualBucketOptions({
  activeTab,
  api,
  bucketActions,
  dialog,
  setters,
  sidebarNavigationActions,
  snapshotActions,
}: AppConnectionActionBuilderOptions): ManualBucketOptions {
  return {
    activeTab,
    api,
    dialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    chooseBucket: sidebarNavigationActions.chooseBucket,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    loadBucketsWithVisibleBucket: bucketActions.loadBucketsWithVisibleBucket,
    setBucketListNotice: setters.setBucketListNotice,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}
