import { confirmTags } from "./objectDetailSubmit.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface TagActions {
	confirmTags: () => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useTagActions(_options?: unknown): TagActions {
	return { confirmTags };
}
