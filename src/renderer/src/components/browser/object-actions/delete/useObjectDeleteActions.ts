import type { BuckyApi } from "../../../../../../preload/api.js";
import type {
  BrowseTabState,
  HeadObjectDetails,
  RendererSnapshot,
} from "../../../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { ActiveObjectSelection } from "../../../../state/objectSelectionStoreSelectors.js";
import type { ObjectDetailsActions } from "../../details/useObjectDetailsActions.js";
import { createObjectDeleteActions, type ObjectDeleteActions } from "./objectDeleteActionRunner.js";
import { createOptimisticDeleteActionRunner } from "./optimisticDeleteActionRunner.js";
import type {
  OptimisticDeleteActions,
  OptimisticDeleteActionsOptions,
} from "./optimisticDeleteActionTypes.js";
export type { ObjectDeleteActions } from "./objectDeleteActionRunner.js";
export type {
  OptimisticDeleteActions,
  OptimisticDeleteApi,
} from "./optimisticDeleteActionTypes.js";

type FocusUpdater<T extends number | string> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

interface DeleteActionsOptions {
  api: Pick<BuckyApi, "bucketVersioning" | "startDelete" | "updateTab">;
  latestDialog(): DialogState;
  latestInspector(): HeadObjectDetails | undefined;
  latestPage(): ObjectPageState;
  latestSelection(): ActiveObjectSelection;
  focusActions: {
    setFocusedRowId(update: FocusUpdater<string>): void;
    setSelectedIndexAnchor(update: FocusUpdater<number>): void;
  };
  applySnapshot(next: RendererSnapshot): void;
  clearDeletedPreviewState: ObjectDetailsActions["clearDeletedPreviewState"];
  closeContextMenus(): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  setDialog(update: DialogStateUpdater): void;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function useObjectDeleteActions({
  api,
  latestDialog,
  latestInspector,
  latestPage,
  latestSelection,
  focusActions,
  applySnapshot,
  clearDeletedPreviewState,
  closeContextMenus,
  latestActiveTab,
  latestSnapshot,
  setDialog,
  setInspector,
  setObjectPage,
}: DeleteActionsOptions): ObjectDeleteActions {
  const { applyOptimisticDelete } = useOptimisticDeleteActions({
    api,
    applySnapshot,
    clearDeletedPreviewState,
    closeContextMenus,
    focusActions,
    latestActiveTab,
    latestPage,
    latestSnapshot,
    setInspector,
    setObjectPage,
  });

  return createObjectDeleteActions({
    api,
    applyOptimisticDelete,
    latestActiveTab,
    latestDialog,
    latestInspector,
    latestSelection,
    setDialog,
    setObjectPage,
  });
}

export function useOptimisticDeleteActions(
  options: OptimisticDeleteActionsOptions,
): OptimisticDeleteActions {
  return createOptimisticDeleteActionRunner(options);
}
