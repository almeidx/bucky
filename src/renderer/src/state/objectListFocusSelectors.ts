import { useSelector } from "@tanstack/react-store";
import { objectListFocusStore, type ObjectListFocusState } from "./objectListFocusStoreCore.js";

export function useObjectListFocusState(): ObjectListFocusState {
  return useSelector(objectListFocusStore);
}

export function useFocusedRowId(): string | undefined {
  return useSelector(objectListFocusStore, (state) => state.focusedRowId);
}

export function useSelectedIndexAnchor(): number | undefined {
  return useSelector(objectListFocusStore, (state) => state.selectedIndexAnchor);
}
