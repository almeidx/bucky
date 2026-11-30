import type { AppState, BrowseTabState, ConnectionId, DirectJumpResult } from "../../../../shared/types.js";
import { clearInspectorDetails } from "../../components/browser/cleanup/browserCleanup.js";
import { loadObjectDetailsForLocation } from "../../components/browser/details/objectDetails.js";
import { isRowSoftCeilingReached, openRowSoftCeilingDialog } from "../../components/dialogs/rowSoftCeiling.js";
import { setOpeningBucket } from "../../state/appUiStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import { setPreview } from "../../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId } from "../../state/objectListFocusStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { loadBucketsWithVisibleBucket, updateVisibleBucketStatus } from "../buckets/bucketList.js";
import { buckyApi } from "../buckyApi.js";
import { promptForRegionAdoption } from "../region-adoption/regionAdoptionPromptState.js";
import { beginDirectJumpRequest, isCurrentDirectJumpRequest } from "../request-guards/requestGuards.js";
import {
	directJumpFailurePlan,
	directJumpObjectPageForRows,
	directJumpResultPlan,
	type DirectJumpResultPlan,
	failedDirectJumpObjectPage,
	failedDirectJumpTabUpdateObjectPage,
	resolvedDirectJumpObjectPage,
	resolvingDirectJumpObjectPage,
	staleDirectJumpObjectPage,
} from "./directJumpState.js";

export interface DirectJumpRetryOptions {
	feedbackTarget?: "field" | "page";
	regionAdoptionAttempted?: boolean;
}

/** Resolves a typed path or S3 URI against the active tab and shows where it leads. */
export async function jumpPath(path: string, options: DirectJumpRetryOptions = {}): Promise<void> {
	const tab = getRendererActiveTab();
	if (tab) {
		await jumpPathFromTab(tab, path, options);
	}
}

/**
 * Resolves `path` against `tab`'s connection and bucket. The result is applied
 * only while this is the latest jump and `tab`'s location is still the active one.
 */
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
		setObjectPage(directJumpObjectPageForRows(result.rows, reachedCeiling));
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
