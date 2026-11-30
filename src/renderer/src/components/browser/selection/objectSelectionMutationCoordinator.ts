// TRANSITIONAL(untangle): remove with app/controller
// Selection write ordering is module state in objectSelection.ts; app/browser
// still creates and threads one of these, and nothing reads it.
export type ObjectSelectionMutationCoordinator = Record<string, never>;

// TRANSITIONAL(untangle): remove with app/controller
export function createObjectSelectionMutationCoordinator(): ObjectSelectionMutationCoordinator {
	return {};
}
