import { vi } from "vitest";
import type {
  BrowseTabState,
  HeadObjectDetails,
  RendererSnapshot,
} from "../../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  createOptimisticRenameActionRunner,
  type OptimisticRenameApi,
} from "./optimisticRenameActionRunner.js";
import {
  appState,
  browseTab,
  headDetails,
  objectPage,
  rendererSnapshot,
  row,
  siblingRow,
} from "./optimisticRenameActionRunnerTestFixtures.js";

type FocusUpdater<T extends number | string> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export type UpdateTab = OptimisticRenameApi["updateTab"];

export function createHarness(
  options: {
    latestActiveTab?: () => BrowseTabState | undefined;
    latestSnapshot?: () => RendererSnapshot | undefined;
    page?: ObjectPageState;
    snapshot?: RendererSnapshot;
    updateTab?: UpdateTab;
  } = {},
) {
  const activeTab = browseTab({ selectedKeys: [row.key], selectedRowIds: [row.id] });
  let page = options.page ?? objectPage([row, siblingRow]);
  let inspector: HeadObjectDetails | undefined = headDetails(row.key);
  let focusedRowId: string | undefined = row.id;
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
  const closeContextMenu = vi.fn<() => void>();
  const renamePreviewKey = vi.fn<(sourceKey: string, destinationKey: string) => void>();
  const actions = createOptimisticRenameActionRunner({
    api: { updateTab },
    applySnapshot,
    closeContextMenu,
    focusActions: { setFocusedRowId, setSelectedIndexAnchor },
    latestActiveTab,
    latestSnapshot,
    latestPage: () => page,
    renamePreviewKey,
    setInspector,
    setObjectPage,
  });

  return {
    actions,
    appliedSnapshots,
    closeContextMenu,
    get focusedRowId() {
      return focusedRowId;
    },
    get inspector() {
      return inspector;
    },
    get page() {
      return page;
    },
    renamePreviewKey,
    get selectedIndexAnchor() {
      return selectedIndexAnchor;
    },
    setObjectPage,
    updateTab,
  };
}
