import { vi } from "vitest";
import type { BrowseTabState, BucketSummary, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createConnectionRemovalActions,
  type ConnectionRemovalActionRunnerOptions,
  type ConnectionRemovalApi,
} from "./useConnectionRemovalActions.js";
import {
  activeTab,
  connection,
  removalDialog,
  rendererSnapshot,
} from "./connectionRemovalActionRunnerTestFixtures.js";

export type RemoveConnection = ConnectionRemovalApi["removeConnection"];
type SelectConnection = ConnectionRemovalActionRunnerOptions["selectConnection"];
export type UpdateActiveTab = ConnectionRemovalActionRunnerOptions["updateActiveTab"];

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<ConnectionRemovalApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
    selectConnection?: SelectConnection;
    snapshot?: RendererSnapshot;
    updateActiveTab?: UpdateActiveTab;
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let dialog = options.dialog ?? removalDialog();
  let page = objectPage();
  let buckets: BucketSummary[] = [
    { name: "example-backups", status: "verified", manuallyPinned: false },
  ];
  const snapshot = options.snapshot ?? rendererSnapshot([connection()]);
  const appliedConfigSnapshots: RendererSnapshot[] = [];
  const appliedSnapshots: RendererSnapshot[] = [];
  const api = {
    removeConnection: vi.fn<RemoveConnection>(async () => rendererSnapshot([])),
    ...options.api,
  };
  const applyConfigSnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    appliedConfigSnapshots.push(next);
  });
  const applySnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    appliedSnapshots.push(next);
  });
  const clearBrowserSelection = vi.fn<() => void>();
  const invalidateBucketListRequest = vi.fn<() => void>();
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const latestSnapshot = vi.fn<() => RendererSnapshot | undefined>(() => snapshot);
  const selectConnection = vi.fn<SelectConnection>(
    options.selectConnection ?? (async () => undefined),
  );
  const setBuckets = vi.fn<
    (update: BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[])) => void
  >((update) => {
    buckets = typeof update === "function" ? update(buckets) : update;
  });
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const updateActiveTab = vi.fn<UpdateActiveTab>(options.updateActiveTab ?? (async () => true));
  const actions = createConnectionRemovalActions({
    activeTab: active,
    api,
    applyConfigSnapshot,
    applySnapshot,
    cleanupActions: { clearBrowserSelection },
    latestDialog: () => dialog,
    invalidateBucketListRequest,
    latestActiveTab,
    latestSnapshot,
    selectConnection,
    setBuckets,
    setDialog,
    setObjectPage,
    updateActiveTab,
  } satisfies ConnectionRemovalActionRunnerOptions);

  return {
    actions,
    api,
    appliedConfigSnapshots,
    appliedSnapshots,
    get buckets() {
      return buckets;
    },
    clearBrowserSelection,
    get dialog() {
      return dialog;
    },
    invalidateBucketListRequest,
    get page() {
      return page;
    },
    selectConnection,
    updateActiveTab,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:logs/report.txt",
        type: "object",
        key: "logs/report.txt",
        displayName: "report.txt",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}
