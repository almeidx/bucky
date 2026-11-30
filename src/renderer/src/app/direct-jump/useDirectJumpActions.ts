import { jumpPath, jumpPathFromTab } from "./directJump.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface DirectJumpActions {
	jumpPath: typeof jumpPath;
	jumpPathFromTab: typeof jumpPathFromTab;
}

const directJumpActions: DirectJumpActions = { jumpPath, jumpPathFromTab };

// TRANSITIONAL(untangle): remove with app/controller
export function useDirectJumpActions(_options?: unknown): DirectJumpActions {
	return directJumpActions;
}
