import type { openNewConnectionDialog, refreshBuckets } from "./connectionEditor.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ConnectionCommandActions {
	openNewConnectionDialog: typeof openNewConnectionDialog;
	refreshBuckets: typeof refreshBuckets;
}
