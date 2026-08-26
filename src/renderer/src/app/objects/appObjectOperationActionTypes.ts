import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  HeadObjectDetails,
  ObjectRow,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { ObjectDeleteActions } from "../../components/browser/object-actions/delete/useObjectDeleteActions.js";
import type { ObjectCreationActions } from "../../components/browser/object-actions/create/useObjectCreationActions.js";
import type { ObjectRenameActions } from "../../components/browser/object-actions/rename/objectRenameActionTypes.js";
import type { MetadataActions } from "../../components/dialogs/useMetadataActions.js";
import type { PresignActions } from "../../components/dialogs/usePresignActions.js";
import type { TagActions } from "../../components/dialogs/useTagActions.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { DialogSource } from "../../state/dialogSources.js";

type FocusUpdater<T extends number | string> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export interface ObjectListFocusActions {
  setFocusedRowId(update: FocusUpdater<string>): void;
  setSelectedIndexAnchor(update: FocusUpdater<number>): void;
}

export interface AppObjectOperationActionsOptions {
  api: BuckyApi;
  contextMenuActions: {
    closeContextMenu(): void;
    closeContextMenus(): void;
  };
  focusActions: ObjectListFocusActions;
  objectDetailsActions: Pick<ObjectDetailsActions, "clearDeletedPreviewState" | "renamePreviewKey">;
  setters: {
    setDialog(update: DialogStateUpdater): void;
    setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void;
    setObjectPage(update: ObjectPageUpdater): void;
  };
  snapshotActions: {
    applySnapshot(next: RendererSnapshot): void;
    latestActiveTab(): BrowseTabState | undefined;
    latestSnapshot(): RendererSnapshot | undefined;
  };
}

export interface AppObjectOperationActions {
  confirmCreateObject: ObjectCreationActions["confirmCreateObject"];
  confirmDelete: ObjectDeleteActions["confirmDelete"];
  confirmMetadata: MetadataActions["confirmMetadata"];
  confirmPresign: PresignActions["confirmPresign"];
  confirmRename: ObjectRenameActions["confirmRename"];
  confirmTags: TagActions["confirmTags"];
  openRenameDialog: ObjectRenameActions["openRenameDialog"];
  openCreateObjectDialog: ObjectCreationActions["openCreateObjectDialog"];
  calculateFolderSize(rows: ObjectRow | readonly ObjectRow[], source?: DialogSource): Promise<void>;
  requestDelete: ObjectDeleteActions["requestDelete"];
}
