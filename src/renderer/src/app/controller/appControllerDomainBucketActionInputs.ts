import { closeContextMenus } from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { useAppBucketActions } from "../buckets/useAppBucketActions.js";

type BucketActionsOptions = Parameters<typeof useAppBucketActions>[0];

export function buildDomainBucketActionsOptions({
  api,
  browserRequests,
  chromeActions,
  store,
}: AppControllerDomainActionsOptions): BucketActionsOptions {
  return {
    api,
    bucketListActions: chromeActions.bucketActions,
    browserRequests,
    contextMenuActions: { closeContextMenus },
    setters: {
      setBucketListNotice: store.setBucketListNotice,
      setBuckets: store.setBuckets,
      setDialog,
      setObjectPage: store.setObjectPage,
      setPreview: store.setPreview,
    },
    snapshotActions: {
      applyConfigSnapshot: store.applyConfigSnapshot,
      applySnapshot: store.applySnapshot,
      latestActiveTab: store.latestActiveTab,
      latestSnapshot: store.latestSnapshot,
    },
  };
}
