import type { BrowseTabState, ConnectionMetadata } from "../../../../../shared/types.js";
import { normalizedProviderError } from "../../../app/state/appErrorState.js";
import type { DialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererConnections } from "../../../state/rendererSnapshotStore.js";

interface RegionAdoptionPromptInput {
	connections: readonly ConnectionMetadata[];
	error: unknown;
	options?: RegionAdoptionPromptOptions;
	retryTab: BrowseTabState;
}

interface RegionAdoptionPromptState {
	dialog: Extract<DialogState, { kind: "region-mismatch" }>;
	objectPageStatus: string;
}

interface RegionAdoptionPromptOptions {
	bucket?: string;
	feedbackTarget?: "field" | "page";
	retryPath?: string;
	regionAdoptionAttempted?: boolean;
}

/**
 * Offers to remember the bucket's real region when `error` is a region mismatch
 * the connection can act on. Returns whether the prompt opened; when it did,
 * the caller's failure is reported by the dialog instead.
 */
export function promptForRegionAdoption(
	error: unknown,
	retryTab: BrowseTabState,
	options: RegionAdoptionPromptOptions = {},
): boolean {
	const prompt = regionAdoptionPromptState({ connections: getRendererConnections(), error, options, retryTab });
	if (!prompt) {
		return false;
	}
	setObjectPage((current) => ({ ...current, loading: false, status: prompt.objectPageStatus }));
	setDialog(prompt.dialog);
	return true;
}

export function regionAdoptionPromptState({
	connections,
	error,
	options = {},
	retryTab,
}: RegionAdoptionPromptInput): RegionAdoptionPromptState | undefined {
	const normalized = normalizedProviderError(error);
	const bucket = options.bucket ?? retryTab.bucket;
	if (
		options.regionAdoptionAttempted ||
		normalized?.category !== "region-mismatch" ||
		!normalized.correctRegion ||
		!retryTab.connectionId ||
		!bucket
	) {
		return undefined;
	}
	const connection = connections.find((item) => item.id === retryTab.connectionId);
	if (!shouldOfferRegionAdoption(connection, bucket, normalized.correctRegion)) {
		return undefined;
	}
	return {
		dialog: {
			kind: "region-mismatch",
			connectionId: retryTab.connectionId,
			bucket,
			currentRegion: connection?.bucketRegions[bucket] ?? connection?.region,
			correctRegion: normalized.correctRegion,
			feedbackTarget: options.feedbackTarget,
			retryTab,
			retryPath: options.retryPath,
		},
		objectPageStatus: normalized.message,
	};
}

export function shouldOfferRegionAdoption(
	connection: ConnectionMetadata | undefined,
	bucket: string,
	correctRegion: string,
): boolean {
	const reportedRegion = correctRegion.trim().toLowerCase();
	if (!connection || !bucket || !reportedRegion) {
		return false;
	}
	if (connection.provider === "cloudflare-r2" || connection.provider === "minio") {
		return false;
	}
	const effectiveRegion = (connection.bucketRegions[bucket] ?? connection.region).trim().toLowerCase();
	return effectiveRegion !== reportedRegion;
}
