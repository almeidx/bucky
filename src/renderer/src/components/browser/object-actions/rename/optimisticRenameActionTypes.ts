import type { BrowseTabState } from "../../../../../../shared/types.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";

export interface OptimisticRenameActionsOptions {
	closeContextMenu: () => void;
	latestActiveTab: () => BrowseTabState | undefined;
	setObjectPage: (update: ObjectPageUpdater) => void;
}

export interface OptimisticRenameActions {
	applyOptimisticSingleObjectRename: (renameDialog: RenameDialogState) => Promise<void>;
}
