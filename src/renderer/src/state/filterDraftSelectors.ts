import { useSelector } from "@tanstack/react-store";
import type { TabId } from "../../../shared/types.js";
import { filterDraftStore } from "./filterDraftStoreCore.js";

export function useFilterDraftValue(tabId: TabId | undefined): string | undefined {
  return useSelector(filterDraftStore, (state) =>
    state.draft && state.draft.tabId === tabId ? state.draft.value : undefined,
  );
}
