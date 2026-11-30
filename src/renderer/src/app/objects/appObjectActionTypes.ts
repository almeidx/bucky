import type { InspectorPanelActions } from "../../components/browser/details/useInspectorPanelActions.js";
import type {
	confirmCreateObject,
	openCreateObjectDialog,
} from "../../components/browser/object-actions/create/objectCreation.js";
import type { confirmDelete, requestDelete } from "../../components/browser/object-actions/delete/objectDelete.js";
import type { confirmMetadata, confirmPresign, confirmTags } from "../../components/dialogs/objectDetailSubmit.js";
import type { confirmRename, openRenameDialog } from "../../components/dialogs/objectRename.js";
import type { calculateFolderSize } from "./folderSize.js";

// TRANSITIONAL(untangle): remove with app/controller
export type AppObjectActionsOptions = unknown;

// TRANSITIONAL(untangle): remove with app/controller
export interface AppObjectActions {
	inspectorPanelActions: InspectorPanelActions;
	confirmCreateObject: typeof confirmCreateObject;
	confirmDelete: typeof confirmDelete;
	confirmMetadata: typeof confirmMetadata;
	confirmPresign: typeof confirmPresign;
	confirmRename: typeof confirmRename;
	confirmTags: typeof confirmTags;
	openRenameDialog: typeof openRenameDialog;
	openCreateObjectDialog: typeof openCreateObjectDialog;
	calculateFolderSize: typeof calculateFolderSize;
	requestDelete: typeof requestDelete;
}
