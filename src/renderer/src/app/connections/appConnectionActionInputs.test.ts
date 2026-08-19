import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { BrowserCleanupActions } from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import type { ViewStateActions } from "../../components/browser/view-state/useViewStateActions.js";
import type { SidebarNavigationActions } from "../../components/chrome/useSidebarNavigationActions.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { buildConnectionCommandOptions } from "./appConnectionCommandActionInputs.js";
import { buildConnectionEditorOptions } from "./appConnectionEditorActionInputs.js";
import { buildConnectionImportOptions } from "./appConnectionImportActionInputs.js";
import { buildConnectionManualBucketOptions } from "./appConnectionManualBucketActionInputs.js";
import { buildConnectionRemovalOptions } from "./appConnectionRemovalActionInputs.js";
import { buildConnectionSidebarOptions } from "./appConnectionSidebarActionInputs.js";
import type { AppConnectionActionBuilderOptions } from "./useAppConnectionActions.js";
import type { BucketListActions } from "../buckets/useBucketListActions.js";
import type { ConnectionCommandActions } from "./useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "./useConnectionEditorActions.js";
import type { ManualBucketActions } from "../buckets/useManualBucketActions.js";
import type { AppStoreLifecycle } from "../store-lifecycle/useAppStoreLifecycle.js";

describe("appConnectionActionInputs", () => {
  it("projects command, manual bucket, and import action inputs", () => {
    const options = connectionOptions();

    const commandInput = buildConnectionCommandOptions(options);
    const manualInput = buildConnectionManualBucketOptions(options);
    const importInput = buildConnectionImportOptions(options);

    expect(commandInput.activeTab).toBe(options.activeTab);
    expect(commandInput.loadBuckets).toBe(options.bucketActions.loadBuckets);
    expect(commandInput.setDialog).toBe(options.setters.setDialog);
    expect(manualInput.activeTab).toBe(options.activeTab);
    expect(manualInput.api).toBe(options.api);
    expect(manualInput.dialog).toBe(options.dialog);
    expect(manualInput.applyConfigSnapshot).toBe(options.snapshotActions.applyConfigSnapshot);
    expect(manualInput.chooseBucket).toBe(options.sidebarNavigationActions.chooseBucket);
    expect(manualInput.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(manualInput.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(manualInput.loadBucketsWithVisibleBucket).toBe(
      options.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(manualInput.setBucketListNotice).toBe(options.setters.setBucketListNotice);
    expect(manualInput.setDialog).toBe(options.setters.setDialog);
    expect(manualInput.setObjectPage).toBe(options.setters.setObjectPage);
    expect(importInput.api).toBe(options.api);
    expect(importInput.applyConfigSnapshot).toBe(options.snapshotActions.applyConfigSnapshot);
    expect(importInput.setDialog).toBe(options.setters.setDialog);
    expect(importInput.setObjectPage).toBe(options.setters.setObjectPage);
  });

  it("projects editor and removal action inputs", () => {
    const options = connectionOptions();

    const editorInput = buildConnectionEditorOptions(options);
    const removalInput = buildConnectionRemovalOptions(options);

    expect(editorInput.activeTab).toBe(options.activeTab);
    expect(editorInput.api).toBe(options.api);
    expect(editorInput.dialog).toBe(options.dialog);
    expect(editorInput.applyConfigSnapshot).toBe(options.snapshotActions.applyConfigSnapshot);
    expect(editorInput.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(editorInput.loadBuckets).toBe(options.bucketActions.loadBuckets);
    expect(editorInput.setDialog).toBe(options.setters.setDialog);
    expect(editorInput.setObjectPage).toBe(options.setters.setObjectPage);
    expect(editorInput.setTestingConnectionId).toBe(options.setters.setTestingConnectionId);
    expect(removalInput.activeTab).toBe(options.activeTab);
    expect(removalInput.api).toBe(options.api);
    expect(removalInput.dialog).toBe(options.dialog);
    expect(removalInput.applyConfigSnapshot).toBe(options.snapshotActions.applyConfigSnapshot);
    expect(removalInput.applySnapshot).toBe(options.snapshotActions.applySnapshot);
    expect(removalInput.cleanupActions).toBe(options.cleanupActions);
    expect(removalInput.invalidateBucketListRequest).toBe(
      options.bucketActions.invalidateBucketListRequest,
    );
    expect(removalInput.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(removalInput.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(removalInput.selectConnection).toBe(options.sidebarNavigationActions.selectConnection);
    expect(removalInput.setBuckets).toBe(options.setters.setBuckets);
    expect(removalInput.setDialog).toBe(options.setters.setDialog);
    expect(removalInput.setObjectPage).toBe(options.setters.setObjectPage);
    expect(removalInput.updateActiveTab).toBe(options.viewActions.updateActiveTab);
  });

  it("projects sidebar inputs from prior connection action groups", () => {
    const options = connectionOptions();
    const commandActions = { marker: "command" } as unknown as ConnectionCommandActions;
    const editorActions = { marker: "editor" } as unknown as ConnectionEditorActions;
    const manualBucketActions = { marker: "manual" } as unknown as ManualBucketActions;

    const input = buildConnectionSidebarOptions(
      options,
      commandActions,
      editorActions,
      manualBucketActions,
    );

    expect(input.connectionCommandActions).toBe(commandActions);
    expect(input.connectionEditorActions).toBe(editorActions);
    expect(input.manualBucketActions).toBe(manualBucketActions);
    expect(input.sidebarNavigationActions).toBe(options.sidebarNavigationActions);
  });
});

function connectionOptions(): AppConnectionActionBuilderOptions {
  return {
    activeTab: {
      id: "tab-1" as TabId,
      connectionId: "connection-1" as ConnectionId,
      bucket: "example-backups",
      prefix: "docs/",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: true,
      historyBack: [],
      historyForward: [],
    },
    api: { marker: "api" } as unknown as BuckyApi,
    bucketActions: {
      invalidateBucketListRequest: vi.fn<() => void>(),
      loadBuckets: vi.fn<BucketListActions["loadBuckets"]>(async () => undefined),
      loadBucketsWithVisibleBucket: vi.fn<BucketListActions["loadBucketsWithVisibleBucket"]>(
        async () => undefined,
      ),
    },
    cleanupActions: {
      clearBrowserSelection: vi.fn<() => void>(),
    } as unknown as Pick<BrowserCleanupActions, "clearBrowserSelection">,
    dialog: { kind: "none" } satisfies DialogState,
    setters: {
      setBuckets: vi.fn<AppStoreLifecycle["setBuckets"]>(),
      setBucketListNotice: vi.fn<(update: BucketListNotice | undefined) => void>(),
      setDialog: vi.fn<(update: DialogStateUpdater) => void>(),
      setObjectPage: vi.fn<(update: ObjectPageUpdater) => void>(),
      setTestingConnectionId: vi.fn<(update: ConnectionId | undefined) => void>(),
    },
    sidebarNavigationActions: {
      chooseBucket: vi.fn<SidebarNavigationActions["chooseBucket"]>(async () => undefined),
      selectConnection: vi.fn<SidebarNavigationActions["selectConnection"]>(async () => undefined),
    } as unknown as SidebarNavigationActions,
    snapshotActions: {
      applyConfigSnapshot: vi.fn<(next: RendererSnapshot) => void>(),
      applySnapshot: vi.fn<(next: RendererSnapshot) => void>(),
      latestActiveTab: vi.fn<() => BrowseTabState | undefined>(),
      latestSnapshot: vi.fn<() => RendererSnapshot | undefined>(),
    },
    viewActions: {
      updateActiveTab: vi.fn<ViewStateActions["updateActiveTab"]>(async () => true),
    },
  };
}
