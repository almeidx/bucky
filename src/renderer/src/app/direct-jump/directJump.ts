import type {
	AppState,
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	DirectJumpResult,
	NormalizedError,
} from "../../../../shared/types.js";
import { setOpeningBucket } from "../../state/appUiStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ConnectionDialogSource, DialogSource } from "../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import { setPreview } from "../../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId } from "../../state/objectListFocusStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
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

/**
 * What direct jump still receives from features that are not module functions
 * yet: the row soft ceiling (components/dialogs), the bucket list and bucket
 * status (buckets), the inspector load (object details) and the inspector reset
 * (browser cleanup).
 */
export interface DirectJumpDeps {
	cleanupActions: {
		clearInspectorDetails: () => void;
	};
	isRowSoftCeilingReached: (loadedCount: number, isTruncated: boolean) => boolean;
	loadBucketsWithVisibleBucket: (
		connectionId: ConnectionId,
		bucket: string,
		status?: BucketSummary["status"],
		options?: { source?: ConnectionDialogSource },
	) => Promise<void>;
	loadObjectDetailsForLocation: (
		connectionId: ConnectionId,
		bucket: string,
		key: string,
		includeTags?: boolean,
		expectedSource?: DialogSource,
	) => Promise<unknown>;
	openRowSoftCeilingDialog: (loadedCount: number) => void;
	updateVisibleBucketStatus: (bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void;
}

/** Resolves a typed path or S3 URI against the active tab and shows where it leads. */
export async function jumpPath(
	deps: DirectJumpDeps,
	path: string,
	options: DirectJumpRetryOptions = {},
): Promise<void> {
	const tab = getRendererActiveTab();
	if (tab) {
		await jumpPathFromTab(deps, tab, path, options);
	}
}

/**
 * Resolves `path` against `tab`'s connection and bucket. The result is applied
 * only while this is the latest jump and `tab`'s location is still the active one.
 */
export async function jumpPathFromTab(
	deps: DirectJumpDeps,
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
		deps.updateVisibleBucketStatus(failure.failedBucket, "error", failure.normalizedError);
		setObjectPage(failedDirectJumpObjectPage(failure.status, fieldLocal));
		return;
	}
	if (!isFreshDirectJump(requestId, source)) {
		return;
	}
	if (result.bucket !== source.bucket) {
		await deps.loadBucketsWithVisibleBucket(source.connectionId, result.bucket, "unverified", {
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
	await showResolvedDirectJump(deps, source.connectionId, result, plan);
}

async function showResolvedDirectJump(
	deps: DirectJumpDeps,
	connectionId: ConnectionId,
	result: DirectJumpResult,
	plan: DirectJumpResultPlan,
): Promise<void> {
	deps.updateVisibleBucketStatus(result.bucket, "verified");
	if (result.rows) {
		const reachedCeiling = deps.isRowSoftCeilingReached(result.rows.rows.length, result.rows.isTruncated);
		setObjectPage(directJumpObjectPageForRows(result.rows, reachedCeiling));
		if (reachedCeiling) {
			deps.openRowSoftCeilingDialog(result.rows.rows.length);
		}
	} else {
		setObjectPage(resolvedDirectJumpObjectPage);
	}
	setFocusedRowId(plan.selectedRow?.id);
	setNavigationRowId(plan.selectedRow?.id);
	if (result.selectedKey) {
		setPreview(undefined);
		await deps.loadObjectDetailsForLocation(connectionId, result.bucket, result.selectedKey, false, plan.targetSource);
	} else {
		deps.cleanupActions.clearInspectorDetails();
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
