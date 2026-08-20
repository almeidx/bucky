import { vi } from "vitest";
import type {
  BrowseTabState,
  HeadObjectDetails,
  RendererSnapshot,
} from "../../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  createOptimisticDeleteActionRunner,
  type OptimisticDeleteApi,
} from "./optimisticDeleteActionRunner.js";
import {
  appState,
  browseTab,
  deletedPrefixChildRow,
  deletedPrefixRow,
  deletedRow,
  headDetails,
  keptRow,
  objectPage,
  rendererSnapshot,
} from "./optimisticDeleteActionRunnerTestFixtures.js";

type FocusUpdater<T extends number | string> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export type UpdateTab = OptimisticDeleteApi["updateTab"];

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    latestActiveTab?: () => BrowseTabState | undefined;
    latestSnapshot?: () => RendererSnapshot | undefined;
    page?: ObjectPageState;
    snapshot?: RendererSnapshot;
    updateTab?: UpdateTab;
  } = {},
) {
  const activeTab =
    options.activeTab ??
    browseTab({
      selectedKeys: [deletedRow.key, keptRow.key, deletedPrefixChildRow.key],
      selectedRowIds: [deletedRow.id, keptRow.id, deletedPrefixChildRow.id],
    });
  let page =
    options.page ?? objectPage([deletedRow, keptRow, deletedPrefixRow, deletedPrefixChildRow]);
  let inspector: HeadObjectDetails | undefined = headDetails(deletedRow.key);
  let focusedRowId: string | undefined = deletedRow.id;
  let selectedIndexAnchor: number | undefined = 0;
  let snapshot = options.snapshot ?? rendererSnapshot(appState([activeTab]));
  const appliedSnapshots: RendererSnapshot[] = [];
  const updateTab = options.updateTab ?? vi.fn<UpdateTab>(async (nextTab) => appState([nextTab]));
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => activeTab),
  );
  const latestSnapshot = vi.fn<() => RendererSnapshot | undefined>(
    options.latestSnapshot ?? (() => snapshot),
  );
  const applySnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    snapshot = next;
    appliedSnapshots.push(next);
  });
  const setInspector = vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>(
    (update) => {
      inspector = typeof update === "function" ? update(inspector) : update;
    },
  );
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setFocusedRowId = vi.fn<(update: FocusUpdater<string>) => void>((update) => {
    focusedRowId = typeof update === "function" ? update(focusedRowId) : update;
  });
  const setSelectedIndexAnchor = vi.fn<(update: FocusUpdater<number>) => void>((update) => {
    selectedIndexAnchor = typeof update === "function" ? update(selectedIndexAnchor) : update;
  });
  const clearDeletedPreviewState =
    vi.fn<(deletedKeySet: ReadonlySet<string>, prefixes: readonly string[]) => void>();
  const closeContextMenus = vi.fn<() => void>();
  const actions = createOptimisticDeleteActionRunner({
    api: { updateTab },
    applySnapshot,
    clearDeletedPreviewState,
    closeContextMenus,
    focusActions: { setFocusedRowId, setSelectedIndexAnchor },
    latestActiveTab,
    latestSnapshot,
    latestPage: () => page,
    setInspector,
    setObjectPage,
  });

  return {
    actions,
    appliedSnapshots,
    clearDeletedPreviewState,
    closeContextMenus,
    get focusedRowId() {
      return focusedRowId;
    },
    get inspector() {
      return inspector;
    },
    get page() {
      return page;
    },
    get selectedIndexAnchor() {
      return selectedIndexAnchor;
    },
    setObjectPage,
    updateTab,
  };
}
