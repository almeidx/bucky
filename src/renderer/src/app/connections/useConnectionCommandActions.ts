import type { refreshBuckets } from "../buckets/bucketList.js";
import type { openNewConnectionDialog } from "./connectionEditor.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ConnectionCommandActions {
	openNewConnectionDialog: typeof openNewConnectionDialog;
	refreshBuckets: typeof refreshBuckets;
}
