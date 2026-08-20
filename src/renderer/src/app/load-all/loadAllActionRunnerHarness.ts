import { vi } from "vitest";
import type { BrowseTabState, BucketSummary, NormalizedError } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createLoadAllActions,
  type LoadAllActionApi,
  type LoadAllActionRunnerOptions,
} from "./loadAllActionRunner.js";
import { activeTab, objectPage, objectRow } from "./loadAllActionRunnerTestFixtures.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";

export type ListPrefix = LoadAllActionApi["listPrefix"];
export type CancelListPrefixRequest = LoadAllActionApi["cancelListPrefixRequest"];

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<LoadAllActionApi>;
    cancelState?: LoadAllCancelState;
    dialog?: DialogState;
    isRowSoftCeilingReached?: LoadAllActionRunnerOptions["isRowSoftCeilingReached"];
    latestActiveTab?: () => BrowseTabState | undefined;
    page?: ObjectPageState;
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = options.page ?? objectPage();
  let requestIdSequence = 0;
  const api = {
    listPrefix: vi.fn<ListPrefix>(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      rows: [objectRow("logs/b.txt")],
      continuationToken: undefined,
      isTruncated: false,
      loadedCount: 2,
      statusMessage: "Loaded 2 objects.",
    })),
    cancelListPrefixRequest: vi.fn<CancelListPrefixRequest>(async () => undefined),
    ...options.api,
  };
  const cancelState =
    "cancelState" in options
      ? options.cancelState
      : ({
          canceled: false,
          requestId: "load-all-page-1",
          rowsLoaded: 1,
        } satisfies LoadAllCancelState);
  const loadAllRequests = {
    beginLoadAllRequest: vi.fn<(rowsLoaded: number) => LoadAllCancelState>((rowsLoaded) => ({
      canceled: false,
      rowsLoaded,
    })),
    cancelLoadAllRequest: vi.fn<() => LoadAllCancelState | undefined>(() => cancelState),
    finishLoadAllRequest: vi.fn<(state: LoadAllCancelState) => void>(),
    isCurrentLoadAllRequest: vi.fn<(state: LoadAllCancelState) => boolean>(() => true),
    nextLoadAllPageRequestId: vi.fn<() => string>(() => {
      requestIdSequence += 1;
      return `load-all-page-${requestIdSequence}`;
    }),
    setLoadAllPageRequest: vi.fn<
      (state: LoadAllCancelState, requestId: string, rowsLoaded: number) => void
    >((state, requestId) => {
      state.requestId = requestId;
    }),
  };
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const updateViewState = vi.fn<
    (patch: Partial<BrowseTabState>, failureLabel: string) => Promise<boolean>
  >(async () => true);
  const updateVisibleBucketStatus =
    vi.fn<(bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void>();
  const actions = createLoadAllActions({
    activeTab: active,
    api,
    latestDialog: () => dialog,
    page,
    loadAllRequests,
    isRowSoftCeilingReached: options.isRowSoftCeilingReached ?? (() => false),
    latestActiveTab,
    openRowSoftCeilingDialog: vi.fn<(loadedCount: number) => void>(),
    setDialog,
    setObjectPage,
    updateViewState,
    updateVisibleBucketStatus,
  } satisfies LoadAllActionRunnerOptions);

  return {
    actions,
    api,
    get dialog() {
      return dialog;
    },
    loadAllRequests,
    get page() {
      return page;
    },
    updateViewState,
    updateVisibleBucketStatus,
  };
}
