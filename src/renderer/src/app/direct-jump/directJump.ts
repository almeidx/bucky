import { startsWithS3UriScheme } from "../../../../shared/modelPathHelpers.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	DirectJumpResult,
	NormalizedError,
	ObjectRow,
} from "../../../../shared/types.js";
import { clearInspectorDetails } from "../../components/browser/cleanup/browserCleanup.js";
import { loadObjectDetailsForLocation } from "../../components/browser/details/objectDetails.js";
import { normalizeManualBucketName } from "../../components/dialogs/manualBucketInput.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../../components/dialogs/rowSoftCeiling.js";
import { setOpeningBucket } from "../../state/appUiStore.js";
import { historyForDestination } from "../../state/browseTabNavigationHelpers.js";
import {
	type DialogSource,
	dialogSourceFromTab,
	isActiveDialogSource,
	isActiveDialogSourceInState,
} from "../../state/dialogSources.js";
import { setPreview } from "../../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId } from "../../state/objectListFocusStore.js";
import { DIRECT_JUMP_RESOLVING_STATUS, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { loadBucketsWithVisibleBucket, updateVisibleBucketStatus } from "../buckets/bucketList.js";
import { buckyApi } from "../buckyApi.js";
import { refreshedPrefixObjectPage } from "../prefixes/prefixListing.js";
import { promptForRegionAdoption } from "../region-adoption/regionAdoptionPromptState.js";
import { beginDirectJumpRequest, isCurrentDirectJumpRequest } from "../request-guards/requestGuards.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";
interface DirectJumpRetryOptions {
	feedbackTarget?: "field" | "page";
	regionAdoptionAttempted?: boolean;
}

export async function jumpPath(path: string, options: DirectJumpRetryOptions = {}): Promise<void> {
	const tab = getRendererActiveTab();
	if (tab) {
		await jumpPathFromTab(tab, path, options);
	}
}

export async function jumpPathFromTab(
	tab: BrowseTabState,
	path: string,
	options: DirectJumpRetryOptions = {},
): Promise<void> {
	const source = dialogSourceFromTab(tab);
	if (!source) {
		return;
	}
	const requestId = beginDirectJumpRequest();
	const fieldLocal = options.feedbackTarget === "field";
	setOpeningBucket(undefined);
	setObjectPage((current) => resolvingDirectJumpObjectPage(current, options.feedbackTarget, path));
	let result: DirectJumpResult;
	try {
		result = await buckyApi().directJump(source.connectionId, source.bucket, path);
	} catch (error) {
		if (!isFreshDirectJump(requestId, source)) {
			return;
		}
		const failure = directJumpFailurePlan(source.bucket, path, error);
		if (
			promptForRegionAdoption(error, tab, {
				bucket: failure.regionAdoptionBucket,
				feedbackTarget: options.feedbackTarget,
				retryPath: path,
				regionAdoptionAttempted: options.regionAdoptionAttempted,
			})
		) {
			return;
		}
		updateVisibleBucketStatus(failure.failedBucket, "error", failure.normalizedError);
		setObjectPage(failedDirectJumpObjectPage(failure.status, fieldLocal));
		return;
	}
	if (!isFreshDirectJump(requestId, source)) {
		return;
	}
	if (result.bucket !== source.bucket) {
		await loadBucketsWithVisibleBucket(source.connectionId, result.bucket, "unverified", {
			source: { tabId: source.tabId, connectionId: source.connectionId },
		});
		if (!isFreshDirectJump(requestId, source)) {
			return;
		}
	}
	const plan = directJumpResultPlan(tab, source, result);
	let state: AppState;
	try {
		state = await buckyApi().updateTab(plan.nextTab);
	} catch (error) {
		if (isFreshDirectJump(requestId, source)) {
			setObjectPage(failedDirectJumpTabUpdateObjectPage(error, fieldLocal));
		}
		return;
	}
	if (!isFreshDirectJump(requestId, source)) {
		return;
	}
	if (!isActiveDialogSourceInState(state, plan.targetSource)) {
		setObjectPage(staleDirectJumpObjectPage);
		return;
	}
	applyTabState(state);
	await showResolvedDirectJump(source.connectionId, result, plan);
}

async function showResolvedDirectJump(
	connectionId: ConnectionId,
	result: DirectJumpResult,
	plan: DirectJumpResultPlan,
): Promise<void> {
	updateVisibleBucketStatus(result.bucket, "verified");
	if (result.rows) {
		const reachedCeiling = isRowSoftCeilingReached(result.rows.rows.length, result.rows.isTruncated);
		setObjectPage(refreshedPrefixObjectPage(result.rows, reachedCeiling));
		if (reachedCeiling) {
			openRowSoftCeilingDialog(result.rows.rows.length);
		}
	} else {
		setObjectPage(resolvedDirectJumpObjectPage);
	}
	setFocusedRowId(plan.selectedRow?.id);
	setNavigationRowId(plan.selectedRow?.id);
	if (result.selectedKey) {
		setPreview(undefined);
		await loadObjectDetailsForLocation(connectionId, result.bucket, result.selectedKey, false, plan.targetSource);
	} else {
		clearInspectorDetails();
		setPreview(undefined);
	}
}

function isFreshDirectJump(requestId: number, source: DialogSource): boolean {
	if (!isCurrentDirectJumpRequest(requestId)) {
		return false;
	}
	if (!isActiveDialogSource(getRendererActiveTab(), source)) {
		setObjectPage(staleDirectJumpObjectPage);
		return false;
	}
	return true;
}

export const STALE_DIRECT_JUMP_STATUS = "Path context changed. Submit the path again to continue.";

export function resolvingDirectJumpObjectPage(
	current: ObjectPageState,
	feedbackTarget: "field" | "page" = "page",
	submittedValue?: string,
): ObjectPageState {
	return {
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		directJumpFeedback: feedbackTarget,
		directJumpFieldError: undefined,
		directJumpPreviousStatus: current.directJumpFeedback ? current.directJumpPreviousStatus : current.status,
		directJumpSubmittedValue: feedbackTarget === "field" ? submittedValue : undefined,
		loading: true,
		status: DIRECT_JUMP_RESOLVING_STATUS,
	};
}

export function resolvedDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
	const {
		directJumpFeedback: _,
		directJumpFieldError: __,
		directJumpPreviousStatus,
		directJumpSubmittedValue: ___,
		...page
	} = current;
	return {
		...page,
		loading: false,
		status: directJumpPreviousStatus ?? current.status,
	};
}

export function failedDirectJumpObjectPage(
	status: string,
	fieldLocal: boolean,
): (current: ObjectPageState) => ObjectPageState {
	return (current) => {
		const page = resolvedDirectJumpObjectPage(current);
		return fieldLocal
			? {
					...page,
					directJumpFeedback: "field",
					directJumpFieldError: status,
					directJumpPreviousStatus: current.directJumpPreviousStatus,
					directJumpSubmittedValue: current.directJumpSubmittedValue,
				}
			: { ...page, status };
	};
}

export function failedDirectJumpTabUpdateObjectPage(
	error: unknown,
	fieldLocal: boolean,
): (current: ObjectPageState) => ObjectPageState {
	return failedDirectJumpObjectPage(`Path update failed: ${userActionErrorMessage(error)}`, fieldLocal);
}

export function staleDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
	const {
		directJumpFeedback: _,
		directJumpFieldError: __,
		directJumpPreviousStatus: ___,
		directJumpSubmittedValue: ____,
		...page
	} = current;
	return {
		...page,
		loading: false,
		status: STALE_DIRECT_JUMP_STATUS,
	};
}

export function isResolvingFieldDirectJumpObjectPage(
	page: Pick<ObjectPageState, "directJumpFeedback" | "loading" | "status">,
): boolean {
	return page.directJumpFeedback === "field" && page.loading && page.status === DIRECT_JUMP_RESOLVING_STATUS;
}

interface DirectJumpResultPlan {
	nextTab: BrowseTabState;
	selectedRow: ObjectRow | undefined;
	targetSource: DialogSource;
}

export function selectedDirectJumpRow(result: Pick<DirectJumpResult, "rows" | "selectedKey">): ObjectRow | undefined {
	return result.selectedKey && result.rows
		? result.rows.rows.find((row) => row.key === result.selectedKey && row.type !== "prefix")
		: undefined;
}

export function directJumpTargetSource(
	source: DialogSource,
	result: Pick<DirectJumpResult, "bucket" | "prefix">,
): DialogSource {
	return {
		tabId: source.tabId,
		connectionId: source.connectionId,
		bucket: result.bucket,
		prefix: result.prefix,
	};
}

export function directJumpTabState(
	tab: BrowseTabState,
	result: Pick<DirectJumpResult, "bucket" | "prefix" | "selectedKey">,
	selectedRow: ObjectRow | undefined,
): BrowseTabState {
	const destination = {
		connectionId: tab.connectionId,
		bucket: result.bucket,
		prefix: result.prefix,
	};

	return {
		...tab,
		bucket: result.bucket,
		prefix: result.prefix,
		sort: undefined,
		selectedKeys: result.selectedKey ? [result.selectedKey] : [],
		selectedRowIds: selectedRow ? [selectedRow.id] : [],
		loaded: true,
		...historyForDestination(tab, destination),
	};
}

export function directJumpResultPlan(
	tab: BrowseTabState,
	source: DialogSource,
	result: DirectJumpResult,
): DirectJumpResultPlan {
	const selectedRow = selectedDirectJumpRow(result);
	return {
		nextTab: directJumpTabState(tab, result, selectedRow),
		selectedRow,
		targetSource: directJumpTargetSource(source, result),
	};
}

interface DirectJumpFailurePlan {
	failedBucket: string;
	normalizedError?: NormalizedError;
	regionAdoptionBucket: string;
	status: string;
}

function directJumpBucketForPath(currentBucket: string, path: string): string {
	return startsWithS3UriScheme(path.trim()) ? normalizeManualBucketName(path) : currentBucket;
}

export function directJumpFailurePlan(currentBucket: string, path: string, error: unknown): DirectJumpFailurePlan {
	const normalizedError = normalizedProviderError(error);
	const regionAdoptionBucket = directJumpBucketForPath(currentBucket, path);
	return {
		failedBucket: regionAdoptionBucket || currentBucket,
		normalizedError,
		regionAdoptionBucket,
		status: normalizedError?.message ?? (error instanceof Error ? error.message : "Path jump failed."),
	};
}
