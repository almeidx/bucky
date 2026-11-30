import type { confirmDelete, requestDelete } from "./objectDelete.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ObjectDeleteActions {
	confirmDelete: typeof confirmDelete;
	requestDelete: typeof requestDelete;
}
