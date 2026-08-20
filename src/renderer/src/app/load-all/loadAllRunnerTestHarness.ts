import { vi } from "vitest";
import type { BrowseTabState, BucketSummary, NormalizedError } from "../../../../shared/types.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { ListPrefix } from "./loadAllActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectPage,
  objectRow,
  source,
} from "./loadAllActionRunnerTestFixtures.js";
import { runLoadAllRows } from "./loadAllActionRunner.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";

export function createLoadAllRunnerHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<LoadAllRunnerDependencies["api"]>;
    initialCancelState?: Partial<LoadAllCancelState>;
    isCurrentLoadAllRequest?: (state: LoadAllCancelState) => boolean;
    isRowSoftCeilingReached?: LoadAllRunnerDependencies["isRowSoftCeilingReached"];
    latestActiveTab?: () => BrowseTabState | undefined;
    onBeginLoadAllRequest?: (state: LoadAllCancelState) => void;
    page?: ObjectPageState;
  } = {},
) {
  let page = options.page ?? objectPage({ continuationToken: "next", isTruncated: true });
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
    ...options.api,
  };
  let lastCancelState: LoadAllCancelState | undefined;
  const loadAllRequests = {
    beginLoadAllRequest: vi.fn<(rowsLoaded: number) => LoadAllCancelState>((rowsLoaded) => {
      const state = {
        canceled: false,
        rowsLoaded,
        ...options.initialCancelState,
      };
      lastCancelState = state;
      options.onBeginLoadAllRequest?.(state);
      return state;
    }),
    cancelLoadAllRequest: vi.fn<() => LoadAllCancelState | undefined>(),
    finishLoadAllRequest: vi.fn<(state: LoadAllCancelState) => void>(),
    isCurrentLoadAllRequest: vi.fn<(state: LoadAllCancelState) => boolean>(
      options.isCurrentLoadAllRequest ?? (() => true),
    ),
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
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => options.activeTab ?? activeTab()),
  );
  const openRowSoftCeilingDialog = vi.fn<(loadedCount: number) => void>();
  const updateVisibleBucketStatus =
    vi.fn<(bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void>();
  const dependencies = {
    api,
    loadAllRequests,
    isRowSoftCeilingReached: options.isRowSoftCeilingReached ?? (() => false),
    latestActiveTab,
    latestPage: () => page,
    openRowSoftCeilingDialog,
    setObjectPage,
    updateVisibleBucketStatus,
  } satisfies LoadAllRunnerDependencies;

  return {
    api,
    connectionId,
    get lastCancelState() {
      return lastCancelState;
    },
    loadAllRequests,
    get page() {
      return page;
    },
    run: () => runLoadAllRows(source, dependencies),
    openRowSoftCeilingDialog,
    updateVisibleBucketStatus,
  };
}
