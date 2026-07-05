import { useSelector } from "@tanstack/react-store";
import type { ObjectRow } from "../../../shared/types.js";
import { objectPageStore, type ObjectPageState } from "./objectPageStoreCore.js";

export function useObjectPageState(): ObjectPageState {
  return useSelector(objectPageStore);
}

export function useObjectPageRows(): ObjectRow[] {
  return useSelector(objectPageStore, (state) => state.rows);
}

export function useObjectPageFullyLoaded(): boolean {
  return useSelector(objectPageStore, (state) => state.fullyLoaded);
}

export function useObjectPageIsTruncated(): boolean {
  return useSelector(objectPageStore, (state) => state.isTruncated);
}
