import { createStore } from "@tanstack/react-store";

export interface ObjectListFocusState {
  focusedRowId?: string;
  selectedIndexAnchor?: number;
}

export type FocusValue = number | string;
export type FocusUpdater<T extends FocusValue> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export const INITIAL_OBJECT_LIST_FOCUS_STATE: ObjectListFocusState = {};

export const objectListFocusStore = createStore(INITIAL_OBJECT_LIST_FOCUS_STATE, (store) => ({
  setFocusedRowId(update: FocusUpdater<string>): void {
    store.setState((state) => {
      const focusedRowId = resolveFocusUpdate(state.focusedRowId, update);
      return focusedRowId === state.focusedRowId ? state : { ...state, focusedRowId };
    });
  },
  setSelectedIndexAnchor(update: FocusUpdater<number>): void {
    store.setState((state) => {
      const selectedIndexAnchor = resolveFocusUpdate(state.selectedIndexAnchor, update);
      return selectedIndexAnchor === state.selectedIndexAnchor
        ? state
        : { ...state, selectedIndexAnchor };
    });
  },
  resetObjectListFocus(): void {
    store.setState(() => INITIAL_OBJECT_LIST_FOCUS_STATE);
  },
}));

function resolveFocusUpdate<T extends FocusValue>(
  current: T | undefined,
  update: FocusUpdater<T>,
): T | undefined {
  return typeof update === "function" ? update(current) : update;
}
