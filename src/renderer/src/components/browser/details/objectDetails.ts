import { DEFAULT_PRESIGN_SECONDS } from "../../../../../shared/constants.js";
import type { BucketSummary, ConnectionId, HeadObjectDetails, NormalizedError } from "../../../../../shared/types.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { normalizedProviderError, objectDetailsErrorMarksBucketError } from "../../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { type DialogState, setDialog } from "../../../state/dialogStore.js";
import { setInspector, setPreview } from "../../../state/objectDetailsStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { type ObjectDetailsRequestState, setObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";
import { formatKeyValueLines } from "../../dialogs/keyValueDialogState.js";
import { metadataValuesFromDetails } from "../../dialogs/metadataRewriteValues.js";

/**
 * What object details still receive from features that are not module functions
 * yet: the inspector load guards (browser cleanup) and the bucket status update
 * (buckets).
 */
export interface ObjectDetailsDeps {
	beginObjectDetailsLoad: () => number;
	isCurrentObjectDetailsLoad: (requestId: number) => boolean;
	updateVisibleBucketStatus: (bucketName: string, status: BucketSummary["status"], error?: NormalizedError) => void;
}

type ObjectDetailDialogKind = "metadata" | "presign" | "tags";

/**
 * Loads an object's details into the inspector. Resolves to `undefined` when
 * the load failed, was superseded by a newer one, or `expectedSource` is no
 * longer the active tab location.
 */
export async function loadObjectDetailsForLocation(
	deps: ObjectDetailsDeps,
	connectionId: ConnectionId,
	bucket: string,
	key: string,
	includeTags = false,
	expectedSource?: DialogSource,
): Promise<HeadObjectDetails | undefined> {
	const requestId = deps.beginObjectDetailsLoad();
	const requestTarget = { bucket, connectionId, key, requestId };
	const clearRequestIfOwned = (current: ObjectDetailsRequestState | undefined) =>
		current?.requestId === requestId ? undefined : current;
	setObjectDetailsRequest({ ...requestTarget, status: "loading" });
	const isCurrentLoadForSource = () =>
		deps.isCurrentObjectDetailsLoad(requestId) &&
		(!expectedSource || isActiveDialogSource(getRendererActiveTab(), expectedSource));

	try {
		const details = await buckyApi().headObject(connectionId, bucket, key, includeTags);
		if (!isCurrentLoadForSource()) {
			setObjectDetailsRequest(clearRequestIfOwned);
			return undefined;
		}
		setInspector(details);
		setObjectDetailsRequest(clearRequestIfOwned);
		deps.updateVisibleBucketStatus(bucket, "verified");
		return details;
	} catch (error) {
		if (!isCurrentLoadForSource()) {
			setObjectDetailsRequest(clearRequestIfOwned);
			return undefined;
		}
		const normalized = normalizedProviderError(error);
		const message = normalized?.message ?? (error instanceof Error ? error.message : "Object details failed.");
		if (normalized && objectDetailsErrorMarksBucketError(normalized)) {
			deps.updateVisibleBucketStatus(bucket, "error", normalized);
		}
		setObjectDetailsRequest({ ...requestTarget, message, status: "error" });
		setObjectPage((current) => ({ ...current, loading: false, status: message }));
		return undefined;
	}
}

export async function loadInspector(deps: ObjectDetailsDeps, key: string, includeTags = false): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab?.connectionId || !tab.bucket) {
		return;
	}
	await loadObjectDetailsForLocation(deps, tab.connectionId, tab.bucket, key, includeTags);
}

export function openMetadataDialog(deps: ObjectDetailsDeps, key: string): Promise<void> {
	return openObjectDetailDialog(deps, "metadata", key);
}

export function openPresignDialog(deps: ObjectDetailsDeps, key: string): Promise<void> {
	return openObjectDetailDialog(deps, "presign", key);
}

export function openTagsDialog(deps: ObjectDetailsDeps, key: string): Promise<void> {
	return openObjectDetailDialog(deps, "tags", key);
}

async function openObjectDetailDialog(
	deps: ObjectDetailsDeps,
	kind: ObjectDetailDialogKind,
	key: string,
): Promise<void> {
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (!source) {
		return;
	}
	const details = await loadObjectDetailsForLocation(
		deps,
		source.connectionId,
		source.bucket,
		key,
		kind === "tags",
		source,
	);
	if (!details) {
		if (!isActiveDialogSource(getRendererActiveTab(), source)) {
			setObjectPage((current) => ({ ...current, status: objectDetailDialogStaleStatus(kind) }));
		}
		return;
	}
	setPreview(undefined);
	setDialog(objectDetailDialogState(kind, source, details));
}

function objectDetailDialogStaleStatus(kind: ObjectDetailDialogKind): string {
	switch (kind) {
		case "metadata":
			return "Metadata rewrite selection changed. Select the object again to rewrite metadata.";
		case "presign":
			return "Presign selection changed. Select the object again to create a presigned URL.";
		case "tags":
			return "Tag edit selection changed. Select the object again to edit tags.";
	}
}

function objectDetailDialogState(
	kind: ObjectDetailDialogKind,
	source: DialogSource,
	details: HeadObjectDetails,
): Extract<DialogState, { kind: ObjectDetailDialogKind }> {
	switch (kind) {
		case "metadata":
			return {
				kind: "metadata",
				source,
				key: details.key,
				contentType: details.contentType ?? "",
				contentDisposition: details.contentDisposition ?? "",
				contentEncoding: details.contentEncoding ?? "",
				cacheControl: details.cacheControl ?? "",
				userMetadata: formatKeyValueLines(details.metadata),
				storageClass: details.storageClass,
				original: metadataValuesFromDetails(details),
			};
		case "presign":
			return {
				kind: "presign",
				source,
				key: details.key,
				expires: DEFAULT_PRESIGN_SECONDS,
				filename: "",
			};
		case "tags":
			return {
				kind: "tags",
				source,
				key: details.key,
				tags: formatKeyValueLines(details.tags ?? {}),
				original: details.tags ?? {},
			};
	}
}
