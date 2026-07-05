import { objectListFocusStore, type FocusUpdater } from "./objectListFocusStoreCore.js";

export function setFocusedRowId(update: FocusUpdater<string>): void {
  objectListFocusStore.actions.setFocusedRowId(update);
}

export function setSelectedIndexAnchor(update: FocusUpdater<number>): void {
  objectListFocusStore.actions.setSelectedIndexAnchor(update);
}

export function resetObjectListFocus(): void {
  objectListFocusStore.actions.resetObjectListFocus();
}
