import type { AppState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createLayoutActions,
  type LayoutActions as LayoutActionsContract,
  type LayoutApi,
} from "./layoutActionRunner.js";
import type { InspectorFocusRestore } from "./inspectorFocusHandoff.js";
import type { LayoutState } from "./layoutState.js";

interface LayoutActionsOptions {
  api: LayoutApi;
  layout?: LayoutState;
  applyLayoutState(state: AppState): void;
  captureInspectorFocusHandoff?(): InspectorFocusRestore | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export type { LayoutActions } from "./layoutActionRunner.js";

export function useLayoutActions({
  api,
  layout,
  applyLayoutState,
  captureInspectorFocusHandoff,
  setObjectPage,
}: LayoutActionsOptions): LayoutActionsContract {
  return createLayoutActions({
    api,
    layout,
    applyLayoutState,
    captureInspectorFocusHandoff,
    setObjectPage,
  });
}
