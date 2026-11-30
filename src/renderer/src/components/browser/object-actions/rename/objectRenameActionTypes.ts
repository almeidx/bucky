import type { confirmRename, openRenameDialog } from "../../../dialogs/objectRename.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectRenameActions {
	confirmRename: typeof confirmRename;
	openRenameDialog: typeof openRenameDialog;
}
