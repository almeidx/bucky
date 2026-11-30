import { formatCount } from "../../../../shared/modelFormatting.js";
import type { BrowseTabState, ListPrefixResult, NormalizedError, ObjectRow } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { selectedRowsForTab, uniqueStrings } from "../state/appCollectionState.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";

export interface RegionRetryOptions {
	regionAdoptionAttempted?: boolean;
	restoreSelection?: boolean;
	source?: DialogSource;
	staleStatus?: string;
}

interface PrefixRefreshFailureState {
	normalized?: NormalizedError;
	status: string;
}

export const REFRESHING_OBJECTS_STATUS = "Refreshing objects.";

export function prefixRefreshOptions(tab: BrowseTabState, options: RegionRetryOptions): RegionRetryOptions {
	return {
		...options,
		source: options.source ?? dialogSourceFromTab(tab),
	};
}

export function loadingPrefixObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		loading: true,
		status: current.loading && current.status === "Loading prefix." ? current.status : REFRESHING_OBJECTS_STATUS,
	};
}

export function refreshedPrefixObjectPage(result: ListPrefixResult, reachedCeiling: boolean): ObjectPageState {
	const status = reachedCeiling
		? `Loaded ${formatCount(result.rows.length)} rows; row soft ceiling reached.`
		: result.statusMessage;
	return {
		rows: result.rows,
		continuationToken: result.continuationToken,
		continuationMessage: result.isTruncated ? status : undefined,
		continuationStatus: reachedCeiling ? "row-ceiling" : undefined,
		isTruncated: result.isTruncated,
		loading: false,
		status,
		fullyLoaded: !result.isTruncated,
	};
}

export function refreshedPrefixTab(tab: BrowseTabState): BrowseTabState {
	return {
		...tab,
		loaded: true,
		selectedKeys: [],
		selectedRowIds: [],
	};
}

export function restoredPrefixTab(tab: BrowseTabState, rows: ObjectRow[]): BrowseTabState {
	const selectedRows = selectedRowsForTab(tab, rows);
	return {
		...tab,
		loaded: true,
		selectedKeys: uniqueStrings(selectedRows.map((row) => row.key)),
		selectedRowIds: selectedRows.map((row) => row.id),
	};
}

export function prefixStateUpdateFailedObjectPage(
	current: ObjectPageState,
	error: unknown,
	operation: "prefix" | "refresh" = "prefix",
): ObjectPageState {
	return {
		...current,
		loading: false,
		status: `${operation === "refresh" ? "Refresh" : "Prefix"} state update failed: ${userActionErrorMessage(error)}`,
	};
}

export function prefixRefreshFailureState(error: unknown): PrefixRefreshFailureState {
	const normalized = normalizedProviderError(error);
	return {
		normalized,
		status: normalized?.message ?? (error instanceof Error ? error.message : "Refresh failed."),
	};
}
