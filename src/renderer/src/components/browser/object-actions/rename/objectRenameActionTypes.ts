import type { BrowseTabState, ObjectRow, RemoteCopyMode } from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { ActiveObjectSelection } from "../../../../state/objectSelectionStoreSelectors.js";
import type { ObjectRenameApi } from "./objectRenameActionRunner.js";
import type { RenameDialogOpenMode } from "./objectRenameDialogState.js";

export interface ObjectRenameActionsOptions {
	api: ObjectRenameApi;
	latestDialog: () => DialogState;
	latestSelection: () => ActiveObjectSelection;
	closeContextMenu: () => void;
	latestActiveTab: () => BrowseTabState | undefined;
	setDialog: (update: DialogStateUpdater) => void;
	setObjectPage: (update: ObjectPageUpdater) => void;
}

export interface ObjectRenameActions {
	confirmRename: () => Promise<void>;
	openRenameDialog: (
		rows?: ObjectRow[],
		source?: DialogSource,
		operation?: RemoteCopyMode,
		mode?: RenameDialogOpenMode,
	) => void;
}
