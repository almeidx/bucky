import type {
  BrowseTabState,
  HeadObjectDetails,
  ObjectRow,
  RemoteCopyMode,
  RendererSnapshot,
} from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { ActiveObjectSelection } from "../../../../state/objectSelectionStoreSelectors.js";
import type { ObjectRenameApi } from "./objectRenameActionRunner.js";
import type { RenameDialogOpenMode } from "./objectRenameDialogState.js";
import type { ObjectDetailsActions } from "../../details/useObjectDetailsActions.js";
import type { OptimisticRenameApi } from "./useOptimisticRenameActions.js";

export type FocusUpdater<T extends number | string> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export interface ObjectRenameActionsOptions {
  api: ObjectRenameApi & OptimisticRenameApi;
  latestDialog(): DialogState;
  latestPage(): ObjectPageState;
  latestSelection(): ActiveObjectSelection;
  focusActions: {
    setFocusedRowId(update: FocusUpdater<string>): void;
    setSelectedIndexAnchor(update: FocusUpdater<number>): void;
  };
  applySnapshot(next: RendererSnapshot): void;
  closeContextMenu(): void;
  latestActiveTab(): BrowseTabState | undefined;
  latestSnapshot(): RendererSnapshot | undefined;
  renamePreviewKey: ObjectDetailsActions["renamePreviewKey"];
  setDialog(update: DialogStateUpdater): void;
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface ObjectRenameActions {
  confirmRename(): Promise<void>;
  openRenameDialog(
    rows?: ObjectRow[],
    source?: DialogSource,
    operation?: RemoteCopyMode,
    mode?: RenameDialogOpenMode,
  ): void;
}
