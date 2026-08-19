import { vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  ListPrefixResult,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";
import {
  runStartupPrefixLoad,
  type StartupPrefixRunnerDependencies,
} from "./startupPrefixRunner.js";
import { connection, snapshot, tab } from "./startupPrefixStateTestHelpers.js";
import { listResult, stateWithTab } from "./startupPrefixRunnerTestFixtures.js";

export function createHarness({
  active = tab(),
  cancelState = {
    canceled: false,
    kind: "refresh",
    requestId: "request-1",
  } satisfies PageListCancelState,
  isCurrentPageListRequest = () => true,
  isRowSoftCeilingReached = () => false,
  listError,
  listResult: nextListResult = listResult(),
  next = snapshot([connection()]),
  updateTab,
}: {
  active?: BrowseTabState;
  cancelState?: PageListCancelState;
  isCurrentPageListRequest?(cancelState: PageListCancelState): boolean;
  isRowSoftCeilingReached?(loadedCount: number, isTruncated: boolean, ceiling?: number): boolean;
  listError?: unknown;
  listResult?: ListPrefixResult;
  next?: RendererSnapshot;
  updateTab?: StartupPrefixRunnerDependencies["api"]["updateTab"];
} = {}) {
  let objectPage: ObjectPageState = {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
  const persistedState = stateWithTab(next, { ...active, loaded: true });
  const api = {
    listPrefix: vi.fn<StartupPrefixRunnerDependencies["api"]["listPrefix"]>(async () => {
      if (listError) {
        throw listError;
      }
      return nextListResult;
    }),
    updateTab:
      updateTab ??
      vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(async () => persistedState),
  };
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(() => active);
  const beginPageListRequest = vi.fn<(kind: PageListCancelState["kind"]) => PageListCancelState>(
    () => cancelState,
  );
  const finishPageListRequest = vi.fn<(cancelState: PageListCancelState) => void>();
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    objectPage = typeof update === "function" ? update(objectPage) : update;
  });
  const dependencies: StartupPrefixRunnerDependencies = {
    api,
    applyTabState: vi.fn<(state: ReturnType<typeof stateWithTab>) => void>(),
    isRowSoftCeilingReached:
      vi.fn<(loadedCount: number, isTruncated: boolean, ceiling?: number) => boolean>(
        isRowSoftCeilingReached,
      ),
    latestActiveTab,
    openRowSoftCeilingDialog: vi.fn<(loadedCount: number, ceiling?: number) => void>(),
    pageListRequests: {
      beginPageListRequest,
      finishPageListRequest,
      isCurrentPageListRequest:
        vi.fn<(cancelState: PageListCancelState) => boolean>(isCurrentPageListRequest),
    },
    setCanceledPageList: vi.fn<(cancelState: PageListCancelState) => void>(),
    setDialog: vi.fn<(update: DialogState) => void>(),
    setObjectPage,
  };

  return {
    active,
    api,
    applyTabState: dependencies.applyTabState,
    beginPageListRequest,
    cancelState,
    dependencies,
    finishPageListRequest,
    latestActiveTab,
    get objectPage() {
      return objectPage;
    },
    openRowSoftCeilingDialog: dependencies.openRowSoftCeilingDialog,
    persistedState,
    run: () => runStartupPrefixLoad(active, next, dependencies),
    setCanceledPageList: dependencies.setCanceledPageList,
    setDialog: dependencies.setDialog,
  };
}

export function deferredPersistence(): {
  promise: Promise<AppState>;
  reject(error: unknown): void;
  resolve(state: AppState): void;
  started(): void;
  waitUntilStarted: Promise<void>;
} {
  let reject!: (error: unknown) => void;
  let resolve!: (state: AppState) => void;
  let started!: () => void;
  const promise = new Promise<AppState>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });
  const waitUntilStarted = new Promise<void>((innerResolve) => {
    started = innerResolve;
  });
  return { promise, reject, resolve, started, waitUntilStarted };
}
