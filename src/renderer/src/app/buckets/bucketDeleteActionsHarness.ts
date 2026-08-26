import { vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  BucketSummary,
  PreviewResult,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createBucketDeleteActions,
  type BucketDeleteActionsOptions,
} from "./bucketDeleteActions.js";
import { bucket, deleteDialog, snapshot, tab } from "./bucketDeleteActionsTestFixtures.js";

export type BucketDeleteApi = BucketDeleteActionsOptions["api"];

function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:configs/manifest.json",
        type: "object",
        key: "configs/manifest.json",
        displayName: "manifest.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded configs.",
    fullyLoaded: true,
  };
}

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<BucketDeleteApi>;
    buckets?: BucketSummary[];
    dialog?: DialogState;
    page?: ObjectPageState;
    snapshot?: RendererSnapshot;
  } = {},
) {
  let activeTab = options.activeTab ?? tab();
  let bucketListNotice: BucketListNotice | undefined = { kind: "loading", message: "Loading." };
  let buckets = options.buckets ?? [bucket()];
  let dialog = options.dialog ?? deleteDialog();
  let page = options.page ?? objectPage();
  const currentSnapshot = options.snapshot ?? snapshot(["example-backups", "missing-archive"]);
  const api = {
    deleteBucket: vi.fn<BucketDeleteApi["deleteBucket"]>(async () => undefined),
    updateConnection: vi.fn<BucketDeleteApi["updateConnection"]>(async () => currentSnapshot),
    updateTab: vi.fn<BucketDeleteApi["updateTab"]>(async (nextTab) => {
      activeTab = nextTab;
      return { tabs: [nextTab], activeTabId: nextTab.id } as AppState;
    }),
    ...options.api,
  };
  const applyConfigSnapshot = vi.fn<(next: RendererSnapshot) => void>();
  const applySnapshot = vi.fn<(next: RendererSnapshot) => void>();
  const clearInspectorDetails = vi.fn<() => void>();
  const closeContextMenus = vi.fn<() => void>();
  const invalidateBucketListRequest = vi.fn<() => void>();
  const setFocusedRowId = vi.fn<(update: string | undefined) => void>();
  const setSelectedIndexAnchor = vi.fn<(update: number | undefined) => void>();
  const setBucketListNotice = vi.fn<(update: BucketListNotice | undefined) => void>((update) => {
    bucketListNotice = update;
  });
  const setBuckets = vi.fn<BucketDeleteActionsOptions["setBuckets"]>((update) => {
    buckets = typeof update === "function" ? update(buckets) : update;
  });
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setPreview = vi.fn<(update: ObjectDetailsUpdater<PreviewResult>) => void>();
  const setNavigationRowId = vi.fn<(update: string | undefined) => void>();
  const actionOptions: BucketDeleteActionsOptions = {
    api,
    applyConfigSnapshot,
    applySnapshot,
    cleanupActions: { clearInspectorDetails },
    closeContextMenus,
    latestDialog: () => dialog,
    focusActions: {
      setFocusedRowId,
      setNavigationRowId,
      setSelectedIndexAnchor,
    },
    invalidateBucketListRequest,
    latestActiveTab: () => activeTab,
    latestSnapshot: () => currentSnapshot,
    setBucketListNotice,
    setBuckets,
    setDialog,
    setObjectPage,
    setPreview,
  };
  const actions = createBucketDeleteActions(actionOptions);

  return {
    actions,
    api,
    applyConfigSnapshot,
    applySnapshot,
    get bucketListNotice() {
      return bucketListNotice;
    },
    get buckets() {
      return buckets;
    },
    clearInspectorDetails,
    closeContextMenus,
    get dialog() {
      return dialog;
    },
    invalidateBucketListRequest,
    options: actionOptions,
    get page() {
      return page;
    },
    setBucketListNotice,
    setBuckets,
    setDialog,
    setFocusedRowId,
    setObjectPage,
    setPreview,
    setSelectedIndexAnchor,
  };
}
