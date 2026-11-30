import { createDefaultTab } from "../../../../../shared/modelDefaults.js";
import type { BrowseTabState } from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../../state/appSession.js";
import { isActiveConnectionSelectionSource } from "../../../state/dialogSourceActiveGuards.js";
import { connectionSelectionSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { ConnectionSelectionSource } from "../../../state/dialogSources.js";
import { isTabActivationTargetInState } from "../../../state/dialogSourceStateGuards.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { applyTabState, getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";

export const STALE_VIEW_STATE_STATUS = "View state changed. Repeat the action to continue.";

let tabWriteTail: Promise<unknown> = Promise.resolve();

onAppSessionReset(() => {
	tabWriteTail = Promise.resolve();
});

// Persisted tab writes run one at a time in request order, and each write reads
// the tab when it starts rather than when it was requested. A selection write
// that queued behind a prefix navigation therefore sees the new prefix and can
// stand down instead of sending the old one back to the main process.
export function enqueueTabWrite<T>(write: () => Promise<T>): Promise<T> {
	const result = tabWriteTail.then(write);
	tabWriteTail = result.catch(() => undefined);
	return result;
}

/**
 * Persists a patch to the active tab. With a `source`, the write stands down
 * when the active tab no longer matches it, before or after the round trip.
 * Rejects when the main process refuses the write.
 */
export function updateActiveTab(
	patch: Partial<BrowseTabState>,
	options: { source?: ConnectionSelectionSource; staleStatus?: string } = {},
): Promise<boolean> {
	const { source, staleStatus } = options;
	return enqueueTabWrite(async () => {
		const current = getRendererActiveTab();
		if (source && !isActiveConnectionSelectionSource(current, source)) {
			return false;
		}
		const next = { ...(current ?? createDefaultTab()), ...patch };
		const state = await buckyApi().updateTab(next);
		if (
			source &&
			(!isActiveConnectionSelectionSource(getRendererActiveTab(), source) || !isTabActivationTargetInState(state, next))
		) {
			setObjectPage((page) => ({ ...page, loading: false, status: staleStatus ?? STALE_VIEW_STATE_STATUS }));
			return false;
		}
		applyTabState(state);
		return true;
	});
}

/** `updateActiveTab` guarded by the tab it started from, reporting a refused write in the object-page status. */
export async function updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean> {
	const source = connectionSelectionSourceFromTab(getRendererActiveTab());
	try {
		return await updateActiveTab(patch, source ? { source } : {});
	} catch (error) {
		if (source && !isActiveConnectionSelectionSource(getRendererActiveTab(), source)) {
			setObjectPage((page) => ({ ...page, loading: false, status: STALE_VIEW_STATE_STATUS }));
			return false;
		}
		setObjectPage((page) => ({ ...page, status: `${failureLabel}: ${userActionErrorMessage(error)}` }));
		return false;
	}
}
