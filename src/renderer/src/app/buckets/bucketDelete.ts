import { toast } from "sonner";
import type {
	AppState,
	BrowseTabState,
	BucketSummary,
	RendererConnectionMetadata,
	RendererSnapshot,
	UpdateConnectionInput,
} from "../../../../shared/types.js";
import { isLocalPinnedBucketRemoval } from "../../components/dialogs/dialogHelpers.js";
import { setBucketListNotice, setBuckets } from "../../state/bucketListStore.js";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameDeleteBucketDialog } from "../../state/dialogSourceComparisons.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { type DialogState, getDialogState, setDialog } from "../../state/dialogStore.js";
import { setPreview } from "../../state/objectDetailsStore.js";
import { setFocusedRowId, setNavigationRowId, setSelectedIndexAnchor } from "../../state/objectListFocusStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import {
	applyConfigSnapshot,
	applyTabState,
	getRendererActiveTab,
	getRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { buckyApi } from "../buckyApi.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";
import { invalidateBucketListLoad } from "./bucketList.js";

export type BucketDeleteConfirmationPlan =
	| { kind: "noop" }
	| { kind: "stale"; bucket: BucketSummary; source: ConnectionDialogSource }
	| {
			kind: "delete-provider";
			bucket: BucketSummary;
			removePinnedBucket: false;
			source: ConnectionDialogSource;
	  }
	| {
			kind: "remove-pinned";
			bucket: BucketSummary;
			removePinnedBucket: true;
			source: ConnectionDialogSource;
			update: UpdateConnectionInput;
	  };

type ConfirmedBucketDeletePlan = Exclude<BucketDeleteConfirmationPlan, { kind: "noop" } | { kind: "stale" }>;

export function requestDeleteBucket(bucket: BucketSummary, source: ConnectionDialogSource): void {
	setDialog({ kind: "confirm-delete-bucket", bucket, source, typed: "" });
}

/**
 * Carries out the open delete-bucket confirmation: deletes the bucket at the
 * provider, or only unpins one that is pinned locally and not verified, then
 * clears every saved tab that pointed at it.
 *
 * `clearInspectorDetails` is passed in until browser cleanup is a module.
 */
export async function confirmDeleteBucket(clearInspectorDetails: () => void): Promise<void> {
	const plan = planBucketDeleteConfirmation(getDialogState(), getRendererActiveTab(), getRendererSnapshot());
	if (plan.kind === "noop") {
		return;
	}
	if (plan.kind === "stale") {
		closeDeleteBucketDialogAsStale(plan.bucket, plan.source);
		return;
	}
	if (await executeBucketDelete(plan)) {
		await completeBucketDelete(plan, clearInspectorDetails);
	}
}

export function planBucketDeleteConfirmation(
	dialog: DialogState,
	activeTab: BrowseTabState | undefined,
	snapshot: RendererSnapshot | undefined,
): BucketDeleteConfirmationPlan {
	if (dialog.kind !== "confirm-delete-bucket" || dialog.typed !== dialog.bucket.name) {
		return { kind: "noop" };
	}
	const { bucket, source } = dialog;
	if (!isActiveConnectionDialogSource(activeTab, source)) {
		return { kind: "stale", bucket, source };
	}
	if (isLocalPinnedBucketRemoval(bucket)) {
		const connection = snapshot?.config.connections.find((item) => item.id === source.connectionId);
		if (!connection) {
			return { kind: "stale", bucket, source };
		}
		return {
			kind: "remove-pinned",
			bucket,
			source,
			removePinnedBucket: true,
			update: pinRemovalUpdate(connection, bucket.name),
		};
	}
	return { kind: "delete-provider", bucket, source, removePinnedBucket: false };
}

async function executeBucketDelete(plan: ConfirmedBucketDeletePlan): Promise<boolean> {
	const { bucket, source } = plan;
	try {
		if (plan.kind === "remove-pinned") {
			applyConfigSnapshot(await buckyApi().updateConnection(plan.update));
		} else {
			await buckyApi().deleteBucket(source.connectionId, bucket.name);
		}
	} catch (error) {
		if (!isActiveConnectionDialogSource(getRendererActiveTab(), source)) {
			closeDeleteBucketDialogAsStale(bucket, source);
			return false;
		}
		const operation = plan.removePinnedBucket ? "Remove pinned bucket" : "Delete bucket";
		const failure = `${operation} failed: ${bucketDeleteFailureMessage(error)}`;
		setDialog((current) => (current.kind === "confirm-delete-bucket" ? { ...current, error: failure } : current));
		return false;
	}
	return true;
}

async function completeBucketDelete(plan: ConfirmedBucketDeletePlan, clearInspectorDetails: () => void): Promise<void> {
	const { bucket, source } = plan;
	const api = buckyApi();
	const completionSnapshot = getRendererSnapshot();
	const activeAtCompletion = getRendererActiveTab();
	const activeConnectionMatches = activeAtCompletion?.connectionId === source.connectionId;
	const activeBucketMatches = activeConnectionMatches && activeAtCompletion?.bucket === bucket.name;
	const tabsToClear = clearedDeletedBucketTabs(completionSnapshot?.state.tabs ?? [], source, bucket.name);
	const failures: string[] = [];

	if (plan.kind === "delete-provider") {
		const connection = completionSnapshot?.config.connections.find((item) => item.id === source.connectionId);
		if (connection?.pinnedBuckets.includes(bucket.name)) {
			try {
				applyConfigSnapshot(await api.updateConnection(pinRemovalUpdate(connection, bucket.name)));
			} catch (error) {
				failures.push(`Removing the saved pin failed: ${userActionErrorMessage(error)}.`);
			}
		}
	}

	let latestState: AppState | undefined;
	let tabFailureCount = 0;
	let tabFailureMessage: string | undefined;
	for (const nextTab of tabsToClear) {
		try {
			latestState = await api.updateTab(nextTab);
		} catch (error) {
			tabFailureCount += 1;
			tabFailureMessage ??= userActionErrorMessage(error);
		}
	}
	if (tabFailureCount > 0) {
		failures.push(
			`Clearing ${tabFailureCount} saved ${tabFailureCount === 1 ? "tab" : "tabs"} failed: ${tabFailureMessage}.`,
		);
	}
	if (latestState) {
		applyTabState(latestState);
	}

	setDialog((current) => (isSameDeleteBucketDialog(current, bucket, source) ? { kind: "none" } : current));
	if (activeConnectionMatches) {
		if (plan.kind === "delete-provider") {
			invalidateBucketListLoad();
		}
		setBuckets((current) => current.filter((item) => item.name !== bucket.name));
		setBucketListNotice(undefined);
	}

	const completed = `${plan.removePinnedBucket ? "Removed pinned bucket" : "Deleted bucket"} ${bucket.name}`;
	const status = failures.length ? cleanupFailureStatus(plan, completed, failures) : `${completed}.`;

	if (activeBucketMatches) {
		clearInspectorDetails();
		setPreview(undefined);
		setSelectedIndexAnchor(undefined);
		setFocusedRowId(undefined);
		setNavigationRowId(undefined);
		closeContextMenus();
		setObjectPage({
			rows: [],
			isTruncated: false,
			loading: false,
			status: `${status} Choose a bucket.`,
			fullyLoaded: false,
		});
		return;
	}

	if (activeConnectionMatches) {
		setObjectPage((current) => ({ ...current, status }));
		return;
	}

	if (failures.length) {
		toast.error(status);
	} else {
		toast.success(status);
	}
}

function closeDeleteBucketDialogAsStale(bucket: BucketSummary, source: ConnectionDialogSource): void {
	setDialog((current) => (isSameDeleteBucketDialog(current, bucket, source) ? { kind: "none" } : current));
	setObjectPage((current) => ({
		...current,
		status: "Bucket context changed. Open the bucket menu again to continue.",
	}));
}

function pinRemovalUpdate(connection: RendererConnectionMetadata, bucketName: string): UpdateConnectionInput {
	return {
		id: connection.id,
		pinnedBuckets: connection.pinnedBuckets.filter((item) => item !== bucketName),
	};
}

function clearedDeletedBucketTabs(
	tabs: BrowseTabState[],
	source: ConnectionDialogSource,
	bucketName: string,
): BrowseTabState[] {
	return tabs
		.filter((tab) => tab.connectionId === source.connectionId && tab.bucket === bucketName)
		.map((tab) => ({
			...tab,
			bucket: undefined,
			prefix: "",
			filterText: "",
			sort: undefined,
			selectedKeys: [],
			selectedRowIds: [],
			loaded: false,
			historyBack: [],
			historyForward: [],
		}));
}

function bucketDeleteFailureMessage(error: unknown): string {
	const message = userActionErrorMessage(error);
	const normalizedHint = normalizedProviderError(error)?.hint.trim();
	const recovery = /bucket.?not.?empty|not empty/i.test(message)
		? "Remove all objects, object versions, and delete markers, then retry."
		: normalizedHint;
	if (!recovery || message.includes(recovery)) {
		return message;
	}
	return `${message} ${recovery}`;
}

function cleanupFailureStatus(plan: ConfirmedBucketDeletePlan, completed: string, failures: string[]): string {
	const recovery = plan.removePinnedBucket
		? "Reopen or repoint the affected saved tabs."
		: "The remote deletion succeeded; repair the saved pin or tabs instead of deleting the bucket again.";
	return `${completed}, but local cleanup is incomplete: ${failures.join(" ")} ${recovery}`;
}
