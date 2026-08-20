import { type ClipboardActions, useClipboardActions } from "../../commands/useClipboardActions.js";
import {
  type ContextMenuActions,
  createContextMenuActions,
} from "../../components/menus/contextMenuActionRunner.js";
import {
  closeBucketContextMenu,
  closeContextMenu,
  closeContextMenus,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { type AppBucketActions, useAppBucketActions } from "../buckets/useAppBucketActions.js";
import {
  type AppConnectionActions,
  useAppConnectionActions,
} from "../connections/useAppConnectionActions.js";
import type { AppObjectActions } from "../objects/appObjectActionTypes.js";
import { useAppObjectActions } from "../objects/useAppObjectActions.js";
import {
  type AppTransferActions,
  useAppTransferActions,
} from "../transfers/useAppTransferActions.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import { buildDomainObjectActionsOptions } from "./appControllerDomainObjectActionInputs.js";

export interface AppControllerDomainActions {
  bucketActions: AppBucketActions;
  clipboardActions: ClipboardActions;
  connectionActions: AppConnectionActions;
  contextMenuActions: ContextMenuActions;
  objectActions: AppObjectActions;
  transferActions: AppTransferActions;
}

export function useAppControllerDomainActions({
  api,
  browserActions,
  browserRequests,
  chromeActions,
  store,
}: AppControllerDomainActionsOptions): AppControllerDomainActions {
  const options = { api, browserActions, browserRequests, chromeActions, store };
  const transferActions = useAppTransferActions(buildDomainTransferActionsOptions(options));
  const clipboardActions = useClipboardActions(buildDomainClipboardActionsOptions(options));
  const contextMenuActions = createContextMenuActions(
    buildDomainContextMenuActionsOptions(options),
  );
  const bucketActions = useAppBucketActions(buildDomainBucketActionsOptions(options));
  const connectionActions = useAppConnectionActions(buildDomainConnectionActionsOptions(options));
  const objectActions = useAppObjectActions(
    buildDomainObjectActionsOptions(options, clipboardActions, transferActions),
  );

  return {
    bucketActions,
    clipboardActions,
    connectionActions,
    contextMenuActions,
    objectActions,
    transferActions,
  };
}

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

type ClipboardActionsOptions = Parameters<typeof useClipboardActions>[0];

export function buildDomainClipboardActionsOptions({
  store,
}: AppControllerDomainActionsOptions): ClipboardActionsOptions {
  return {
    latestActiveTab: store.latestActiveTab,
    setObjectPage: store.setObjectPage,
  };
}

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

type ContextMenuActionsOptions = Parameters<typeof createContextMenuActions>[0];

export function buildDomainContextMenuActionsOptions({
  store,
}: AppControllerDomainActionsOptions): ContextMenuActionsOptions {
  return {
    closeBucketContextMenu,
    closeContextMenu,
    latestActiveTab: store.latestActiveTab,
    setObjectPage: store.setObjectPage,
  };
}

type TransferActionsOptions = Parameters<typeof useAppTransferActions>[0];

export function buildDomainTransferActionsOptions({
  api,
  store,
}: AppControllerDomainActionsOptions): TransferActionsOptions {
  return {
    api,
    setters: {
      setDialog,
      setDraggingUpload: store.setDraggingUpload,
      setObjectPage: store.setObjectPage,
    },
    snapshotActions: {
      applyDownloadPreferencesSnapshot: store.applyDownloadPreferencesSnapshot,
      latestActiveTab: store.latestActiveTab,
    },
  };
}
