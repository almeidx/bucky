import { enqueueTabWrite } from "./viewState.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface TabWriteQueue {
	enqueue: typeof enqueueTabWrite;
}

// TRANSITIONAL(untangle): remove with app/controller
export function createTabWriteQueue(): TabWriteQueue {
	return { enqueue: enqueueTabWrite };
}
