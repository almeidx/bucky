import { setDialog } from "../../state/dialogStore.js";
import type { AppChromeActionsOptions } from "../chrome/appChromeActionTypes.js";
import type { AppControllerCoreActionsOptions } from "./appControllerCoreActionTypes.js";

export type AppControllerCoreChromeRootOptions = Pick<
  AppControllerCoreActionsOptions,
  "api" | "browserRequests" | "store"
>;

export function buildCoreChromeActionsOptions({
  api,
  browserRequests,
  store,
}: AppControllerCoreChromeRootOptions): AppChromeActionsOptions {
  return {
    api,
    browserRequests: {
      bucketList: browserRequests.bucketList,
    },
    setters: {
      setBucketListNotice: store.setBucketListNotice,
      setBuckets: store.setBuckets,
      setDialog,
      setObjectPage: store.setObjectPage,
    },
    snapshotActions: {
      applyLayoutState: store.applyLayoutState,
      applyRowSoftCeilingSnapshot: store.applyRowSoftCeilingSnapshot,
      applyVerboseLoggingSnapshot: store.applyVerboseLoggingSnapshot,
      latestActiveTab: store.latestActiveTab,
    },
  };
}
