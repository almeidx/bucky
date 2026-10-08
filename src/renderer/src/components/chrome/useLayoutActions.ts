import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { InspectorFocusRestore } from "./inspectorFocusHandoff.js";
import {
	createLayoutActions,
	type LayoutActions as LayoutActionsContract,
	type LayoutApi,
} from "./layoutActionRunner.js";
import type { LayoutState } from "./layoutState.js";

interface LayoutActionsOptions {
	api: LayoutApi;
	latestLayout: () => LayoutState | undefined;
	applyLayoutState: (state: AppState) => void;
	captureInspectorFocusHandoff?: () => InspectorFocusRestore | undefined;
	setObjectPage: (update: ObjectPageUpdater) => void;
}

export type { LayoutActions } from "./layoutActionRunner.js";

export function useLayoutActions(options: LayoutActionsOptions): LayoutActionsContract {
	return createLayoutActions(options);
}
