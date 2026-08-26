import { createStore, useSelector } from "@tanstack/react-store";

export interface ObjectListFocusState {
  focusedRowId?: string;
  navigationRowId?: string;
  selectionAnchorRowId?: string;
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
      const legacyIndex = resolveFocusUpdate(undefined, update);
      return legacyIndex !== undefined || state.selectionAnchorRowId === undefined
        ? state
        : { ...state, selectionAnchorRowId: undefined };
    });
  },
  setSelectionAnchorRowId(update: FocusUpdater<string>): void {
    store.setState((state) => {
      const selectionAnchorRowId = resolveFocusUpdate(state.selectionAnchorRowId, update);
      return selectionAnchorRowId === state.selectionAnchorRowId
        ? state
        : { ...state, selectionAnchorRowId };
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

export function setSelectionAnchorRowId(update: FocusUpdater<string>): void {
  objectListFocusStore.actions.setSelectionAnchorRowId(update);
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

export function getSelectionAnchorRowId(): string | undefined {
  return objectListFocusStore.state.selectionAnchorRowId;
}

export function useFocusedRowId(): string | undefined {
  return useSelector(objectListFocusStore, (state) => state.focusedRowId);
}
export function useNavigationRowId(): string | undefined {
  return useSelector(objectListFocusStore, (state) => state.navigationRowId);
}
