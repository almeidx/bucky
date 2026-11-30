import { confirmRowSoftCeiling, isRowSoftCeilingReached, openRowSoftCeilingDialog } from "./rowSoftCeiling.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface RowSoftCeilingActions {
	confirmRowSoftCeiling: () => Promise<void>;
	isRowSoftCeilingReached: (loadedCount: number, isTruncated: boolean, ceiling?: number) => boolean;
	openRowSoftCeilingDialog: (loadedCount: number, ceiling?: number) => void;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useRowSoftCeilingActions(_options?: unknown): RowSoftCeilingActions {
	return { confirmRowSoftCeiling, isRowSoftCeilingReached, openRowSoftCeilingDialog };
}
