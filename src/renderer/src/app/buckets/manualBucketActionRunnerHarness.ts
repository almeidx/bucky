import { vi } from "vitest";
import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { BucketListNotice } from "../../state/bucketListStore.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createManualBucketActions,
  type ManualBucketActionRunnerOptions,
  type ManualBucketApi,
} from "./useManualBucketActions.js";
import { activeTab, connection, rendererSnapshot } from "./manualBucketActionRunnerTestFixtures.js";

export type UpdateConnection = ManualBucketApi["updateConnection"];
type LoadBucketsWithVisibleBucket = ManualBucketActionRunnerOptions["loadBucketsWithVisibleBucket"];

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<ManualBucketApi>;
    chooseBucket?: (bucket: string) => Promise<void>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
    snapshot?: RendererSnapshot;
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  let bucketListNotice: BucketListNotice | undefined;
  let snapshot = options.snapshot ?? rendererSnapshot([connection()]);
  const appliedSnapshots: RendererSnapshot[] = [];
  const api = {
    updateConnection: vi.fn<UpdateConnection>(async () =>
      rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]),
    ),
    ...options.api,
  };
  const applyConfigSnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    snapshot = next;
    appliedSnapshots.push(next);
  });
  const chooseBucket = vi.fn<(bucket: string) => Promise<void>>(
    options.chooseBucket ?? (async () => undefined),
  );
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const latestSnapshot = vi.fn<() => RendererSnapshot | undefined>(() => snapshot);
  const loadBucketsWithVisibleBucket = vi.fn<LoadBucketsWithVisibleBucket>(async () => undefined);
  const setBucketListNotice = vi.fn<(update: BucketListNotice | undefined) => void>((update) => {
    bucketListNotice = update;
  });
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createManualBucketActions({
    activeTab: active,
    api,
    applyConfigSnapshot,
    chooseBucket,
    latestDialog: () => dialog,
    latestActiveTab,
    latestSnapshot,
    loadBucketsWithVisibleBucket,
    setBucketListNotice,
    setDialog,
    setObjectPage,
  } satisfies ManualBucketActionRunnerOptions);

  return {
    actions,
    api,
    appliedSnapshots,
    get bucketListNotice() {
      return bucketListNotice;
    },
    set bucketListNotice(next: BucketListNotice | undefined) {
      bucketListNotice = next;
    },
    chooseBucket,
    get dialog() {
      return dialog;
    },
    loadBucketsWithVisibleBucket,
    get page() {
      return page;
    },
  };
}
