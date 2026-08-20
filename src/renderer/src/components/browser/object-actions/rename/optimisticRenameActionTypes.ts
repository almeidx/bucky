import type { BuckyApi } from "../../../../../../preload/api.js";
import type {
  BrowseTabState,
  HeadObjectDetails,
  ObjectRow,
  RenamePlan,
  RendererSnapshot,
} from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";

export type FocusUpdater<T extends number | string> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export type OptimisticRenameApi = Pick<BuckyApi, "updateTab">;

export interface OptimisticRenameActionsOptions {
  api: OptimisticRenameApi;
  closeContextMenu(): void;
  focusActions: {
    setFocusedRowId(update: FocusUpdater<string>): void;
    setSelectedIndexAnchor(update: FocusUpdater<number>): void;
  };
  latestPage(): ObjectPageState;
  applySnapshot(next: RendererSnapshot): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  renamePreviewKey(sourceKey: string, destinationKey: string): void;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface OptimisticRenameActions {
  applyOptimisticSingleObjectRename(
    renameDialog: RenameDialogState,
    row: ObjectRow,
    plan: RenamePlan,
  ): Promise<void>;
}
