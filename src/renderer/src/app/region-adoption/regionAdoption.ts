import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameRegionMismatchDialog } from "../../state/dialogSourceComparisons.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import { type DialogState, getDialogState, setDialog } from "../../state/dialogStore.js";
import { type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { applyConfigSnapshot, getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { buckyApi } from "../buckyApi.js";
import { type DirectJumpDeps, jumpPathFromTab } from "../direct-jump/directJump.js";
import { refreshPrefix } from "../prefixes/prefixListing.js";
import type { PrefixListingDeps } from "../prefixes/prefixPageListTypes.js";
import { userActionErrorMessage } from "../state/appErrorState.js";

type RegionMismatchDialog = Extract<DialogState, { kind: "region-mismatch" }>;

/** The retry after adoption goes through direct jump or prefix listing, so it needs what those still receive. */
export type RegionAdoptionDeps = DirectJumpDeps & PrefixListingDeps;

interface RegionAdoptionRetryTarget {
	retryPath?: string;
	retryTab: BrowseTabState;
	source: DialogSource;
}

export const STALE_REGION_ADOPTION_STATUS = "The original location changed, so the request was not retried.";

/**
 * Remembers the region the open mismatch dialog reports for its bucket, then
 * retries the path jump or prefix listing that failed, provided its location is
 * still the active one.
 */
export async function confirmRegionAdoption(deps: RegionAdoptionDeps): Promise<void> {
	const regionDialog = getDialogState();
	if (regionDialog.kind !== "region-mismatch") {
		return;
	}
	setDialog((current) =>
		isSameRegionMismatchDialog(current, regionDialog) ? { ...current, error: undefined } : current,
	);
	let next: RendererSnapshot;
	try {
		next = await buckyApi().rememberBucketRegion(
			regionDialog.connectionId,
			regionDialog.bucket,
			regionDialog.correctRegion,
		);
	} catch (error) {
		if (closeStaleRegionMismatchDialog(regionDialog)) {
			return;
		}
		const failure = userActionErrorMessage(error);
		setDialog((current) =>
			isSameRegionMismatchDialog(current, regionDialog) ? { ...current, error: failure } : current,
		);
		setObjectPage((current) => regionAdoptionSaveFailureObjectPage(current, failure));
		return;
	}
	applyConfigSnapshot(next);
	if (closeStaleRegionMismatchDialog(regionDialog)) {
		return;
	}
	setDialog((current) => (isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current));
	const retryTarget = regionAdoptionRetryTarget(regionDialog, getRendererActiveTab(), next.state);
	if (!retryTarget) {
		return;
	}
	const retryOptions = { feedbackTarget: regionDialog.feedbackTarget, regionAdoptionAttempted: true };
	if (retryTarget.retryPath !== undefined) {
		await jumpPathFromTab(deps, retryTarget.retryTab, retryTarget.retryPath, retryOptions);
		return;
	}
	await refreshPrefix(deps, retryTarget.retryTab, retryOptions);
}

function closeStaleRegionMismatchDialog(regionDialog: RegionMismatchDialog): boolean {
	if (!isStaleRegionAdoptionDialog(regionDialog, getRendererActiveTab())) {
		return false;
	}
	setDialog((current) => (isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current));
	setObjectPage(staleRegionAdoptionObjectPage);
	return true;
}

export function isStaleRegionAdoptionDialog(regionDialog: RegionMismatchDialog, activeTab?: BrowseTabState): boolean {
	const retrySource = dialogSourceFromTab(regionDialog.retryTab);
	return Boolean(retrySource && !isActiveDialogSource(activeTab, retrySource));
}

export function regionAdoptionRetryTarget(
	regionDialog: RegionMismatchDialog,
	activeTab: BrowseTabState | undefined,
	state: AppState,
): RegionAdoptionRetryTarget | undefined {
	const retryTab = regionDialog.retryTab;
	const source = dialogSourceFromTab(retryTab);
	if (!retryTab || !source || !isActiveDialogSource(activeTab, source) || !isActiveDialogSourceInState(state, source)) {
		return undefined;
	}
	return { retryPath: regionDialog.retryPath, retryTab, source };
}

export function regionAdoptionSaveFailureObjectPage(current: ObjectPageState, message: string): ObjectPageState {
	return {
		...current,
		status: `Bucket region save failed: ${message}`,
	};
}

export function staleRegionAdoptionObjectPage(current: ObjectPageState): ObjectPageState {
	return { ...current, status: STALE_REGION_ADOPTION_STATUS };
}
