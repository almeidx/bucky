import { useSidebarActions } from "../../components/chrome/useSidebarActions.js";
import { getDialogState } from "../../state/dialogStore.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import {
  type ManualBucketActions,
  useManualBucketActions,
} from "../buckets/useManualBucketActions.js";
import type {
  AppConnectionActionBuilderOptions,
  AppConnectionActions,
  AppConnectionActionsOptions,
} from "./appConnectionActionTypes.js";
import {
  type ConnectionCommandActions,
  useConnectionCommandActions,
} from "./useConnectionCommandActions.js";
import {
  type ConnectionEditorActions,
  useConnectionEditorActions,
} from "./useConnectionEditorActions.js";
import { useConnectionImportActions } from "./useConnectionImportActions.js";
import { useConnectionRemovalActions } from "./useConnectionRemovalActions.js";
export type {
  AppConnectionActionBuilderOptions,
  AppConnectionActions,
  AppConnectionActionsOptions,
} from "./appConnectionActionTypes.js";

export function useAppConnectionActions({
  api,
  bucketActions,
  cleanupActions,
  setters,
  sidebarNavigationActions,
  snapshotActions,
  viewActions,
}: AppConnectionActionsOptions): AppConnectionActions {
  const activeTab = useRendererActiveTab();
  const options: AppConnectionActionBuilderOptions = {
    activeTab,
    api,
    bucketActions,
    cleanupActions,
    latestDialog: getDialogState,
    setters,
    sidebarNavigationActions,
    snapshotActions,
    viewActions,
  };
  const commandActions = useConnectionCommandActions(buildConnectionCommandOptions(options));
  const manualBucketActions = useManualBucketActions(buildConnectionManualBucketOptions(options));
  const importActions = useConnectionImportActions(buildConnectionImportOptions(options));
  const editorActions = useConnectionEditorActions(buildConnectionEditorOptions(options));
  const removalActions = useConnectionRemovalActions(buildConnectionRemovalOptions(options));
  const sidebarActions = useSidebarActions(
    buildConnectionSidebarOptions(options, commandActions, editorActions, manualBucketActions),
  );

  return {
    commandActions,
    editorActions,
    importActions,
    manualBucketActions,
    removalActions,
    sidebarActions,
  };
}

type ConnectionCommandOptions = Parameters<typeof useConnectionCommandActions>[0];

export function buildConnectionCommandOptions({
  activeTab,
  bucketActions,
  setters,
}: AppConnectionActionBuilderOptions): ConnectionCommandOptions {
  return {
    activeTab,
    loadBuckets: bucketActions.loadBuckets,
    setDialog: setters.setDialog,
  };
}

type ConnectionEditorOptions = Parameters<typeof useConnectionEditorActions>[0];

export function buildConnectionEditorOptions({
  activeTab,
  api,
  bucketActions,
  latestDialog,
  setters,
  snapshotActions,
}: AppConnectionActionBuilderOptions): ConnectionEditorOptions {
  return {
    activeTab,
    api,
    latestDialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    latestActiveTab: snapshotActions.latestActiveTab,
    loadBuckets: bucketActions.loadBuckets,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    setTestingConnectionId: setters.setTestingConnectionId,
  };
}

type ConnectionImportOptions = Parameters<typeof useConnectionImportActions>[0];

export function buildConnectionImportOptions({
  api,
  setters,
  snapshotActions,
}: AppConnectionActionsOptions): ConnectionImportOptions {
  return {
    api,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    latestSnapshot: snapshotActions.latestSnapshot,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}

type ManualBucketOptions = Parameters<typeof useManualBucketActions>[0];

export function buildConnectionManualBucketOptions({
  activeTab,
  api,
  bucketActions,
  latestDialog,
  setters,
  sidebarNavigationActions,
  snapshotActions,
}: AppConnectionActionBuilderOptions): ManualBucketOptions {
  return {
    activeTab,
    api,
    latestDialog,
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

type ConnectionRemovalOptions = Parameters<typeof useConnectionRemovalActions>[0];

export function buildConnectionRemovalOptions({
  activeTab,
  api,
  bucketActions,
  cleanupActions,
  latestDialog,
  setters,
  sidebarNavigationActions,
  snapshotActions,
  viewActions,
}: AppConnectionActionBuilderOptions): ConnectionRemovalOptions {
  return {
    activeTab,
    api,
    latestDialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    applySnapshot: snapshotActions.applySnapshot,
    cleanupActions,
    invalidateBucketListRequest: bucketActions.invalidateBucketListRequest,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestSnapshot: snapshotActions.latestSnapshot,
    selectConnection: sidebarNavigationActions.selectConnection,
    setBuckets: setters.setBuckets,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
    updateActiveTab: viewActions.updateActiveTab,
  };
}

type SidebarActionsOptions = Parameters<typeof useSidebarActions>[0];

export function buildConnectionSidebarOptions(
  { sidebarNavigationActions }: AppConnectionActionsOptions,
  commandActions: ConnectionCommandActions,
  editorActions: ConnectionEditorActions,
  manualBucketActions: ManualBucketActions,
): SidebarActionsOptions {
  return {
    connectionCommandActions: commandActions,
    connectionEditorActions: editorActions,
    manualBucketActions,
    sidebarNavigationActions,
  };
}
