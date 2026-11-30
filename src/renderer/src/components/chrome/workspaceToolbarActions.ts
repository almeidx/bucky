import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useEffect } from "react";
import type { TabId } from "../../../../shared/types.js";
import { cancelLoadAllRows } from "../../app/load-all/loadAll.js";
import { cancelPageListRequest, refreshPrefix } from "../../app/prefixes/prefixListing.js";
import { clearFilterDraft, filterDraftStore } from "../../state/filterDraftStore.js";
import { getRendererActiveTab, useRendererActiveTabId } from "../../state/rendererSnapshotStore.js";
import { requestLifecycleStore } from "../../state/requestLifecycleStore.js";

/**
 * The refresh control: reloads the active tab's listing, or cancels the refresh
 * in flight when that refresh may not be superseded. A cancellation already
 * under way is not requested twice.
 */
export function refreshOrCancelRefresh(): void {
	const pageListRequest = requestLifecycleStore.state.pageListRequest;
	if (pageListRequest?.kind === "refresh" && !pageListRequest.allowRefreshSupersession) {
		if (!pageListRequest.canceling) {
			cancelPageListRequest();
		}
		return;
	}
	const activeTab = getRendererActiveTab();
	if (activeTab) {
		void refreshPrefix(activeTab);
	}
}

/** The load-all cancel control; a cancellation already under way is not requested twice. */
export function cancelLoadAll(): void {
	const loadAllRequest = requestLifecycleStore.state.loadAllRequest;
	if (loadAllRequest && !loadAllRequest.canceling) {
		cancelLoadAllRows();
	}
}

/**
 * Returns the filter field's change handler. It persists the text through
 * `persist` once typing pauses, then drops the draft the field was showing
 * unless a newer edit replaced it.
 */
export function useDebouncedFilterText(persist: (filterText: string) => Promise<void>): (value: string) => void {
	// The caller runs in the app root, so this subscribes to the active tab's id
	// rather than the tab: the pending filter edit has to be flushed and dropped
	// when the user switches tabs, but not when they edit the prefix, the filter
	// or the sort of the tab they are already on. The handler reads the whole
	// tab when it runs.
	const activeTabId = useRendererActiveTabId();
	const filterDebouncer = useDebouncer(
		(persistFilterText: typeof persist, tabId: TabId | undefined, value: string) => {
			void persistFilterText(value)
				.catch(() => undefined)
				.finally(() => {
					const draft = filterDraftStore.state.draft;
					if (draft && draft.tabId === tabId && draft.value === value) {
						clearFilterDraft();
					}
				});
		},
		{ wait: 200, onUnmount: (debouncer) => debouncer.flush() },
	);

	useEffect(
		() => () => {
			filterDebouncer.flush();
			clearFilterDraft();
		},
		[activeTabId, filterDebouncer],
	);

	return (value) => filterDebouncer.maybeExecute(persist, getRendererActiveTab()?.id, value);
}
