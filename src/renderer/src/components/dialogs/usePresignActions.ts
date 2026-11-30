import { confirmPresign } from "./objectDetailSubmit.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface PresignActions {
	confirmPresign: () => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export function usePresignActions(_options?: unknown): PresignActions {
	return { confirmPresign };
}
