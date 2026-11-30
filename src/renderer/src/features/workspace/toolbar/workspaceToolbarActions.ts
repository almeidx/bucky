import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useEffect } from "react";
import type { TabId } from "../../../../../shared/types.js";
import { clearFilterDraft, filterDraftStore } from "../../../state/filterDraftStore.js";
import { getRendererActiveTab, useRendererActiveTabId } from "../../../state/rendererSnapshotStore.js";
import { requestLifecycleStore } from "../../../state/requestLifecycleStore.js";
import { runCommand } from "../../commands/commands.js";
import { cancelLoadAllRows } from "../../listing/load-all/loadAll.js";
import { updateFilterText } from "../../listing/object-table/objectTableViewStateActions.js";
import { cancelPageListRequest } from "../../listing/prefixes/prefixListing.js";

export function refreshOrCancelRefresh(): void {
	const pageListRequest = requestLifecycleStore.state.pageListRequest;
	if (pageListRequest?.kind === "refresh" && !pageListRequest.allowRefreshSupersession) {
		if (!pageListRequest.canceling) {
			cancelPageListRequest();
		}
		return;
	}
	void runCommand("refresh");
}

export function cancelLoadAll(): void {
	const loadAllRequest = requestLifecycleStore.state.loadAllRequest;
	if (loadAllRequest && !loadAllRequest.canceling) {
		cancelLoadAllRows();
	}
}

export function useDebouncedFilterText(): (value: string) => void {
	// Subscribes to the active tab's id rather than the tab: the pending filter
	// edit has to be flushed and dropped when the user switches tabs, but not
	// when they edit the prefix, the filter or the sort of the tab they are
	// already on. The handler reads the whole tab when it runs.
	const activeTabId = useRendererActiveTabId();
	const filterDebouncer = useDebouncer(
		(tabId: TabId | undefined, value: string) => {
			void updateFilterText(value)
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

	return (value) => filterDebouncer.maybeExecute(getRendererActiveTab()?.id, value);
}
