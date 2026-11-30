import { formatCount } from "../../../../../shared/modelFormatting.js";
import { estimateLoadAll } from "../../../../../shared/modelPlans.js";
import type { ObjectRow, SortColumn, SortDirection } from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import {
	beginLoadAllRequest,
	cancelLoadAllRequest,
	finishLoadAllRequest,
	isCurrentLoadAllRequest,
	type LoadAllCancelState,
	nextRequestId,
	setLoadAllPageRequest,
} from "../../../app/request-guards/requestGuards.js";
import { mergeRows } from "../../../app/state/appCollectionState.js";
import { normalizedProviderError } from "../../../app/state/appErrorState.js";
import { type DialogSource, dialogSourceFromTab, isActiveDialogSource } from "../../../state/dialogSources.js";
import type { DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { getFilterDraftValue } from "../../../state/filterDraftStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { updateVisibleBucketStatus } from "../../buckets/bucketList.js";
import { cancelListPrefixRequest, rowSoftCeilingReachedStatus } from "../prefixes/prefixListing.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../row-ceiling/rowSoftCeiling.js";
import { updateViewState } from "../view-state/viewState.js";

export type LoadAllReason = Extract<DialogState, { kind: "load-all" }>["reason"];
type LoadAllSort = { column: SortColumn; direction: SortDirection };

interface LoadAllPageSnapshot {
	continuationToken: string | undefined;
	isTruncated: boolean;
	rows: ObjectRow[];
}

interface LoadAllProgress extends LoadAllPageSnapshot {
	status: string | undefined;
}

export const STALE_LOAD_ALL_STATUS = "Load all context changed. Open the load-all action again to continue.";
const LOADING_ALL_ROWS_STATUS_PREFIX = "Loading all rows";
const CANCELING_LOAD_ALL_STATUS = "Canceling load all.";

export function requestLoadAll(reason: LoadAllReason = "manual", sort?: LoadAllSort): void {
	const activeTab = getRendererActiveTab();
	const page = getObjectPage();
	const source = dialogSourceFromTab(activeTab);
	if (!source || !page.isTruncated) {
		return;
	}
	setDialog({
		kind: "load-all",
		source,
		reason,
		estimate: estimateLoadAll(page.rows.length, page.isTruncated),
		filterText: getFilterDraftValue(activeTab?.id) ?? activeTab?.filterText ?? "",
		loadedCount: page.rows.length,
		sort,
	});
}

export async function confirmLoadAll(): Promise<void> {
	const intent = getDialogState();
	if (intent.kind !== "load-all") {
		return;
	}
	setDialog({ kind: "none" });
	if (stopForStaleLoadAllSource(intent.source)) {
		return;
	}
	const page = getObjectPage();
	const loaded = !page.continuationToken || page.loading ? !page.isTruncated : await loadRemainingRows(intent.source);
	if (loaded && intent.sort && !stopForStaleLoadAllSource(intent.source)) {
		await updateViewState({ sort: { ...intent.sort, complete: true } }, "Sort update failed");
	}
}

export function cancelLoadAllRows(): void {
	const cancelState = cancelLoadAllRequest();
	if (!cancelState) {
		return;
	}
	if (cancelState.requestId) {
		void cancelListPrefixRequest(cancelState.requestId, "Cancel load all");
	}
	setObjectPage(cancelingLoadAllObjectPage);
}

async function loadRemainingRows(source: DialogSource): Promise<boolean> {
	const page = getObjectPage();
	let progress: LoadAllProgress = {
		rows: page.rows,
		continuationToken: page.continuationToken,
		isTruncated: page.isTruncated,
		status: page.status,
	};
	const cancelState = beginLoadAllRequest(progress.rows.length);
	setObjectPage(loadingLoadAllObjectPage);
	try {
		while (progress.continuationToken) {
			if (
				!isCurrentLoadAllRequest(cancelState) ||
				stopForCanceledLoadAllRequest(progress, cancelState) ||
				stopForRowSoftCeiling(progress)
			) {
				return false;
			}
			const requestId = nextRequestId("load-all");
			setLoadAllPageRequest(cancelState, requestId, progress.rows.length);
			const result = await buckyApi().listPrefix({
				connectionId: source.connectionId,
				bucket: source.bucket,
				prefix: source.prefix,
				continuationToken: progress.continuationToken,
				requestId,
			});
			if (
				!isCurrentLoadAllRequest(cancelState) ||
				stopForStaleLoadAllSource(source) ||
				stopForCanceledLoadAllRequest(progress, cancelState)
			) {
				return false;
			}
			progress = {
				rows: mergeRows(progress.rows, result.rows),
				continuationToken: result.continuationToken,
				isTruncated: result.isTruncated,
				status: result.statusMessage,
			};
			updateVisibleBucketStatus(source.bucket, "verified");
			if (stopForRowSoftCeiling(progress)) {
				return false;
			}
			setObjectPage(loadAllProgressObjectPage({ ...progress, statusMessage: progress.status ?? "" }));
		}
		return true;
	} catch (error) {
		if (
			!isCurrentLoadAllRequest(cancelState) ||
			stopForCanceledLoadAllRequest(progress, cancelState) ||
			stopForStaleLoadAllSource(source)
		) {
			return false;
		}
		const normalized = normalizedProviderError(error);
		updateVisibleBucketStatus(source.bucket, "error", normalized);
		setObjectPage(
			failedLoadAllObjectPage({
				...progress,
				status: normalized?.message ?? (error instanceof Error ? error.message : progress.status || undefined),
			}),
		);
		return false;
	} finally {
		finishLoadAllRequest(cancelState);
	}
}

function stopForCanceledLoadAllRequest(progress: LoadAllProgress, cancelState: LoadAllCancelState): boolean {
	if (!cancelState.canceled) {
		return false;
	}
	setObjectPage(canceledLoadAllObjectPage(progress));
	return true;
}

function stopForRowSoftCeiling(progress: LoadAllProgress): boolean {
	if (!isRowSoftCeilingReached(progress.rows.length, progress.isTruncated)) {
		return false;
	}
	setObjectPage(loadAllSoftCeilingObjectPage(progress));
	openRowSoftCeilingDialog(progress.rows.length);
	return true;
}

function stopForStaleLoadAllSource(source: DialogSource): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), source)) {
		return false;
	}
	setObjectPage(staleLoadAllObjectPage);
	return true;
}

export function loadingLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		loading: true,
		status: `${LOADING_ALL_ROWS_STATUS_PREFIX}.`,
	};
}

export function loadAllProgressObjectPage({
	continuationToken,
	isTruncated,
	rows,
	statusMessage,
}: LoadAllPageSnapshot & { statusMessage: string }): ObjectPageState {
	return {
		rows,
		continuationToken,
		isTruncated,
		loading: Boolean(continuationToken),
		status: continuationToken
			? `${LOADING_ALL_ROWS_STATUS_PREFIX} (${formatCount(rows.length)} loaded).`
			: statusMessage,
		fullyLoaded: !isTruncated,
	};
}

export function failedLoadAllObjectPage({
	continuationToken,
	isTruncated,
	rows,
	status,
}: LoadAllPageSnapshot & { status?: string }): ObjectPageState {
	return {
		rows,
		continuationToken,
		isTruncated,
		loading: false,
		status: status ?? "Load all failed.",
		fullyLoaded: !isTruncated,
	};
}

export function canceledLoadAllObjectPage({
	continuationToken,
	isTruncated,
	rows,
}: LoadAllPageSnapshot): ObjectPageState {
	return {
		rows,
		continuationToken,
		isTruncated,
		loading: false,
		status: `Load all canceled after ${formatCount(rows.length)} loaded.`,
		fullyLoaded: !isTruncated,
	};
}

export function loadAllSoftCeilingObjectPage({
	continuationToken,
	isTruncated,
	rows,
}: LoadAllPageSnapshot): ObjectPageState {
	return {
		rows,
		continuationToken,
		isTruncated,
		loading: false,
		status: rowSoftCeilingReachedStatus(rows.length),
		fullyLoaded: !isTruncated,
	};
}

export function cancelingLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
	return { ...current, status: CANCELING_LOAD_ALL_STATUS };
}

export function isLoadAllProgressStatus(status: string): boolean {
	return status === CANCELING_LOAD_ALL_STATUS || status.startsWith(LOADING_ALL_ROWS_STATUS_PREFIX);
}

export function staleLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
	return { ...current, loading: false, status: STALE_LOAD_ALL_STATUS };
}
