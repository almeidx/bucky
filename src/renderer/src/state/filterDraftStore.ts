import { useSelector } from "@tanstack/react-store";
import type { TabId } from "../../../shared/types.js";
import { sessionStore } from "./appSession.js";

export interface FilterDraft {
	tabId: TabId;
	value: string;
}

export interface FilterDraftState {
	draft?: FilterDraft;
}

const INITIAL_FILTER_DRAFT_STATE: FilterDraftState = {};

export const filterDraftStore = sessionStore(INITIAL_FILTER_DRAFT_STATE, (store) => ({
	setFilterDraft(tabId: TabId, value: string): void {
		store.setState(() => ({ draft: { tabId, value } }));
	},
	clearFilterDraft(): void {
		store.setState(() => INITIAL_FILTER_DRAFT_STATE);
	},
}));

export function setFilterDraft(tabId: TabId, value: string): void {
	filterDraftStore.actions.setFilterDraft(tabId, value);
}

export function clearFilterDraft(): void {
	filterDraftStore.actions.clearFilterDraft();
}

export function getFilterDraftValue(tabId: TabId | undefined): string | undefined {
	const { draft } = filterDraftStore.state;
	return draft && draft.tabId === tabId ? draft.value : undefined;
}

export function useFilterDraftValue(tabId: TabId | undefined): string | undefined {
	return useSelector(filterDraftStore, (state) =>
		state.draft && state.draft.tabId === tabId ? state.draft.value : undefined,
	);
}
