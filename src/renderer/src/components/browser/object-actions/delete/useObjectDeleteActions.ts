import { type BuckyApi } from "../../../../../../preload/api.js";
import {
  type BrowseTabState,
  type HeadObjectDetails,
  type ObjectRow,
  type RendererSnapshot,
} from "../../../../../../shared/types.js";
import { type DialogState, type DialogStateUpdater } from "../../../../state/dialogStore.js";
import { type ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import { type ObjectPageState, type ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import { type ObjectDetailsActions } from "../../details/useObjectDetailsActions.js";
import { createObjectDeleteActions, type ObjectDeleteActions } from "./objectDeleteActionRunner.js";
import { createOptimisticDeleteActionRunner } from "./optimisticDeleteActionRunner.js";
import {
  type OptimisticDeleteActions,
  type OptimisticDeleteActionsOptions,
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
  activeTab?: BrowseTabState;
  api: Pick<BuckyApi, "bucketVersioning" | "startDelete" | "updateTab">;
  dialog: DialogState;
  focusActions: {
    setFocusedRowId(update: FocusUpdater<string>): void;
    setSelectedIndexAnchor(update: FocusUpdater<number>): void;
  };
  inspector?: HeadObjectDetails;
  page: ObjectPageState;
  selectedRows: ObjectRow[];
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
  activeTab,
  api,
  dialog,
  focusActions,
  inspector,
  page,
  selectedRows,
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
    latestSnapshot,
    page,
    setInspector,
    setObjectPage,
  });

  return createObjectDeleteActions({
    activeTab,
    api,
    applyOptimisticDelete,
    dialog,
    inspector,
    latestActiveTab,
    selectedRows,
    setDialog,
    setObjectPage,
  });
}

export function useOptimisticDeleteActions(
  options: OptimisticDeleteActionsOptions,
): OptimisticDeleteActions {
  return createOptimisticDeleteActionRunner(options);
}
