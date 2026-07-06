import { setDialog } from "../../state/dialogStore.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { useAppConnectionActions } from "../connections/useAppConnectionActions.js";

type ConnectionActionsOptions = Parameters<typeof useAppConnectionActions>[0];

export function buildDomainConnectionActionsOptions({
  api,
  browserActions: { sidebarNavigationActions, viewStateActions },
  browserRequests,
  chromeActions,
  store,
}: AppControllerDomainActionsOptions): ConnectionActionsOptions {
  const {
    bucketActions: { invalidateBucketListRequest, loadBuckets, loadBucketsWithVisibleBucket },
  } = chromeActions;

  return {
    api,
    bucketActions: {
      invalidateBucketListRequest,
      loadBuckets,
      loadBucketsWithVisibleBucket,
    },
    cleanupActions: browserRequests.cleanup,
    setters: {
      setBucketListNotice: store.setBucketListNotice,
      setBuckets: store.setBuckets,
      setDialog,
      setObjectPage: store.setObjectPage,
      setTestingConnectionId: store.setTestingConnectionId,
    },
    sidebarNavigationActions,
    snapshotActions: {
      applyConfigSnapshot: store.applyConfigSnapshot,
      applySnapshot: store.applySnapshot,
      latestActiveTab: store.latestActiveTab,
      latestSnapshot: store.latestSnapshot,
    },
    viewActions: { updateActiveTab: viewStateActions.updateActiveTab },
  };
}
