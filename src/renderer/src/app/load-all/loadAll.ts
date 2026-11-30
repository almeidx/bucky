import { formatCount } from "../../../../shared/modelFormatting.js";
import { estimateLoadAll } from "../../../../shared/modelPlans.js";
import type { BrowseTabState, BucketSummary, NormalizedError, ObjectRow } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { getDialogState, setDialog } from "../../state/dialogStore.js";
import { getFilterDraftValue } from "../../state/filterDraftStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { buckyApi } from "../buckyApi.js";
import {
	beginLoadAllRequest,
	cancelLoadAllRequest,
	finishLoadAllRequest,
	isCurrentLoadAllRequest,
	type LoadAllCancelState,
	nextRequestId,
	setLoadAllPageRequest,
} from "../request-guards/requestGuards.js";
import { mergeRows } from "../state/appCollectionState.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";
import type { LoadAllReason, LoadAllSort } from "./loadAllTypes.js";

/**
 * What load-all still receives from features that are not module functions
 * yet: the row soft ceiling (components/dialogs), the bucket status update
 * (buckets) and the tab view-state write (view state).
 */
export interface LoadAllDeps {
	isRowSoftCeilingReached: (loadedCount: number, isTruncated: boolean) => boolean;
	openRowSoftCeilingDialog: (loadedCount: number) => void;
	updateViewState: (patch: Partial<BrowseTabState>, failureLabel: string) => Promise<boolean>;
	updateVisibleBucketStatus: (bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void;
}

interface LoadAllPageSnapshot {
	continuationToken: string | undefined;
	isTruncated: boolean;
	rows: ObjectRow[];
}

interface LoadAllProgress extends LoadAllPageSnapshot {
	status: string | undefined;
}

export const STALE_LOAD_ALL_STATUS = "Load all context changed. Open the load-all action again to continue.";

/** Asks to load every remaining row of the active prefix; `sort` is the sort to complete once they are loaded. */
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

export async function confirmLoadAll(deps: LoadAllDeps): Promise<void> {
	const intent = getDialogState();
	if (intent.kind !== "load-all") {
		return;
	}
	setDialog({ kind: "none" });
	if (stopForStaleLoadAllSource(intent.source)) {
		return;
	}
	const page = getObjectPage();
	const loaded =
		!page.continuationToken || page.loading ? !page.isTruncated : await loadRemainingRows(deps, intent.source);
	if (loaded && intent.sort && !stopForStaleLoadAllSource(intent.source)) {
		await deps.updateViewState({ sort: { ...intent.sort, complete: true } }, "Sort update failed");
	}
}

export function cancelLoadAllRows(): void {
	const cancelState = cancelLoadAllRequest();
	if (!cancelState) {
		return;
	}
	if (cancelState.requestId) {
		void cancelListPrefixRequest(cancelState.requestId);
	}
	setObjectPage(cancelingLoadAllObjectPage);
}

async function cancelListPrefixRequest(requestId: string): Promise<void> {
	try {
		await buckyApi().cancelListPrefixRequest(requestId);
	} catch (error) {
		setObjectPage((current) =>
			loadAllCancelFailureObjectPage(current, "Cancel load all", userActionErrorMessage(error)),
		);
	}
}

/** Pages through the rest of `source`'s prefix. Resolves to whether every row is now loaded. */
async function loadRemainingRows(deps: LoadAllDeps, source: DialogSource): Promise<boolean> {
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
				stopForRowSoftCeiling(deps, progress)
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
			deps.updateVisibleBucketStatus(source.bucket, "verified");
			if (stopForRowSoftCeiling(deps, progress)) {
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
		deps.updateVisibleBucketStatus(source.bucket, "error", normalized);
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

function stopForRowSoftCeiling(deps: LoadAllDeps, progress: LoadAllProgress): boolean {
	if (!deps.isRowSoftCeilingReached(progress.rows.length, progress.isTruncated)) {
		return false;
	}
	setObjectPage(loadAllSoftCeilingObjectPage(progress));
	deps.openRowSoftCeilingDialog(progress.rows.length);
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
		status: "Loading all rows.",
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
		status: continuationToken ? `Loading all rows (${formatCount(rows.length)} loaded).` : statusMessage,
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
		status: `Loaded ${formatCount(rows.length)} rows; row soft ceiling reached.`,
		fullyLoaded: !isTruncated,
	};
}

export function cancelingLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
	return { ...current, status: "Canceling load all." };
}

export function loadAllCancelFailureObjectPage(
	current: ObjectPageState,
	label: string,
	message: string,
): ObjectPageState {
	return { ...current, status: `${label} failed: ${message}` };
}

export function staleLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
	return { ...current, loading: false, status: STALE_LOAD_ALL_STATUS };
}
