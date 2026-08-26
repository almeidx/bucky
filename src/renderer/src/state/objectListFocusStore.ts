import { createStore, useSelector } from "@tanstack/react-store";

export interface ObjectListFocusState {
  focusedRowId?: string;
  navigationRowId?: string;
  selectedIndexAnchor?: number;
}

export type FocusValue = number | string;
export type FocusUpdater<T extends FocusValue> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

const INITIAL_OBJECT_LIST_FOCUS_STATE: ObjectListFocusState = {};

export const objectListFocusStore = createStore(INITIAL_OBJECT_LIST_FOCUS_STATE, (store) => ({
  setFocusedRowId(update: FocusUpdater<string>): void {
    store.setState((state) => {
      const focusedRowId = resolveFocusUpdate(state.focusedRowId, update);
      const navigationRowId = focusedRowId ?? state.navigationRowId;
      return focusedRowId === state.focusedRowId && navigationRowId === state.navigationRowId
        ? state
        : { ...state, focusedRowId, navigationRowId };
    });
  },
  setNavigationRowId(update: FocusUpdater<string>): void {
    store.setState((state) => {
      const navigationRowId = resolveFocusUpdate(state.navigationRowId, update);
      return navigationRowId === state.navigationRowId ? state : { ...state, navigationRowId };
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

export function setFocusedRowId(update: FocusUpdater<string>): void {
  objectListFocusStore.actions.setFocusedRowId(update);
}

export function setNavigationRowId(update: FocusUpdater<string>): void {
  objectListFocusStore.actions.setNavigationRowId(update);
}

export function setSelectedIndexAnchor(update: FocusUpdater<number>): void {
  objectListFocusStore.actions.setSelectedIndexAnchor(update);
}

export function resetObjectListFocus(): void {
  objectListFocusStore.actions.resetObjectListFocus();
}

export function getFocusedRowId(): string | undefined {
  return objectListFocusStore.state.focusedRowId;
}

export function getNavigationRowId(): string | undefined {
  return objectListFocusStore.state.navigationRowId;
}

export function getSelectedIndexAnchor(): number | undefined {
  return objectListFocusStore.state.selectedIndexAnchor;
}

export function useFocusedRowId(): string | undefined {
  return useSelector(objectListFocusStore, (state) => state.focusedRowId);
}

export function useNavigationRowId(): string | undefined {
  return useSelector(objectListFocusStore, (state) => state.navigationRowId);
}

export function useSelectedIndexAnchor(): number | undefined {
  return useSelector(objectListFocusStore, (state) => state.selectedIndexAnchor);
}
