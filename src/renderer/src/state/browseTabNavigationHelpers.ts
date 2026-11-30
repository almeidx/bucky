import type { BrowseLocation, BrowseTabState, ConnectionId } from "../../../shared/types.js";
import { REFRESH_TO_LOAD_STATUS } from "./objectPageStore.js";

const HISTORY_MOUSE_BACK_BUTTON = 3;
const HISTORY_MOUSE_FORWARD_BUTTON = 4;
const MAX_NAVIGATION_HISTORY = 50;

export function historyMouseDirection(button: number): "back" | "forward" | undefined {
	if (button === HISTORY_MOUSE_BACK_BUTTON) {
		return "back";
	}
	if (button === HISTORY_MOUSE_FORWARD_BUTTON) {
		return "forward";
	}
	return undefined;
}

export function locationFromTab(tab: BrowseTabState): BrowseLocation {
	return {
		connectionId: tab.connectionId,
		bucket: tab.bucket,
		prefix: tab.prefix,
	};
}

export type HistoryDestination = BrowseLocation & { connectionId: ConnectionId; bucket: string };

/** The nearest history entry that way, when it names somewhere to go: a connection and a bucket. */
export function historyDestination(
	tab: BrowseTabState | undefined,
	direction: "back" | "forward",
): HistoryDestination | undefined {
	const entry = (direction === "back" ? tab?.historyBack : tab?.historyForward)?.at(-1);
	return entry?.connectionId && entry.bucket
		? { connectionId: entry.connectionId, bucket: entry.bucket, prefix: entry.prefix }
		: undefined;
}

export function historyForDestination(
	tab: BrowseTabState,
	destination: BrowseLocation,
): Pick<BrowseTabState, "historyBack" | "historyForward"> {
	const current = locationFromTab(tab);
	const sameBucket = current.connectionId === destination.connectionId && current.bucket === destination.bucket;
	if (!sameBucket) {
		return { historyBack: [], historyForward: [] };
	}
	if (current.prefix === destination.prefix) {
		return {
			historyBack: tab.historyBack ?? [],
			historyForward: tab.historyForward ?? [],
		};
	}
	return {
		historyBack: trimNavigationHistory([...(tab.historyBack ?? []), current]),
		historyForward: [],
	};
}

/** What a tab keeps of its browsing once it no longer points at the location it showed. */
export function clearedTabBrowseState(): Pick<
	BrowseTabState,
	"filterText" | "historyBack" | "historyForward" | "loaded" | "prefix" | "selectedKeys" | "selectedRowIds" | "sort"
> {
	return {
		prefix: "",
		filterText: "",
		sort: undefined,
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		historyBack: [],
		historyForward: [],
	};
}

export function shellStatusForTab(tab?: BrowseTabState): string {
	if (!tab?.connectionId) {
		return "Choose a connection.";
	}
	if (!tab.bucket) {
		return "Choose a bucket.";
	}
	return REFRESH_TO_LOAD_STATUS;
}

export function trimNavigationHistory(history: BrowseLocation[]): BrowseLocation[] {
	return history.slice(-MAX_NAVIGATION_HISTORY);
}
