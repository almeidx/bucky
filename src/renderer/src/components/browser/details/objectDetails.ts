import { DEFAULT_PRESIGN_SECONDS } from "../../../../../shared/constants.js";
import type { ConnectionId, HeadObjectDetails, NormalizedError } from "../../../../../shared/types.js";
import { updateVisibleBucketStatus } from "../../../app/buckets/bucketList.js";
import { buckyApi } from "../../../app/buckyApi.js";
import { beginObjectDetailsRequest, isCurrentObjectDetailsRequest } from "../../../app/request-guards/requestGuards.js";
import { normalizedProviderError } from "../../../app/state/appErrorState.js";
import { type DialogSource, dialogSourceFromTab, isActiveDialogSource } from "../../../state/dialogSources.js";
import type { DialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { setInspector, setPreview } from "../../../state/objectDetailsStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { type ObjectDetailsRequestState, setObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";
import { formatKeyValueLines } from "../../dialogs/keyValueDialogState.js";
import { metadataValuesFromDetails } from "../../dialogs/metadataRewriteValues.js";

type ObjectDetailDialogKind = "metadata" | "presign" | "tags";

export async function loadObjectDetailsForLocation(
	connectionId: ConnectionId,
	bucket: string,
	key: string,
	includeTags = false,
	expectedSource?: DialogSource,
): Promise<HeadObjectDetails | undefined> {
	const requestId = beginObjectDetailsRequest();
	const requestTarget = { bucket, connectionId, key, requestId };
	const clearRequestIfOwned = (current: ObjectDetailsRequestState | undefined) =>
		current?.requestId === requestId ? undefined : current;
	setInspector(undefined);
	setObjectDetailsRequest({ ...requestTarget, status: "loading" });
	const isCurrentLoadForSource = () =>
		isCurrentObjectDetailsRequest(requestId) &&
		(!expectedSource || isActiveDialogSource(getRendererActiveTab(), expectedSource));

	try {
		const details = await buckyApi().headObject(connectionId, bucket, key, includeTags);
		if (!isCurrentLoadForSource()) {
			setObjectDetailsRequest(clearRequestIfOwned);
			return undefined;
		}
		setInspector(details);
		setObjectDetailsRequest(clearRequestIfOwned);
		updateVisibleBucketStatus(bucket, "verified");
		return details;
	} catch (error) {
		if (!isCurrentLoadForSource()) {
			setObjectDetailsRequest(clearRequestIfOwned);
			return undefined;
		}
		const normalized = normalizedProviderError(error);
		const message = normalized?.message ?? (error instanceof Error ? error.message : "Object details failed.");
		if (normalized && objectDetailsErrorMarksBucketError(normalized)) {
			updateVisibleBucketStatus(bucket, "error", normalized);
		}
		setObjectDetailsRequest({ ...requestTarget, message, status: "error" });
		setObjectPage((current) => ({ ...current, loading: false, status: message }));
		return undefined;
	}
}

export async function loadInspector(key: string): Promise<void> {
	const tab = getRendererActiveTab();
	if (!tab?.connectionId || !tab.bucket) {
		return;
	}
	await loadObjectDetailsForLocation(tab.connectionId, tab.bucket, key);
}

export function openMetadataDialog(key: string): Promise<void> {
	return openObjectDetailDialog("metadata", key);
}

export function openPresignDialog(key: string): Promise<void> {
	return openObjectDetailDialog("presign", key);
}

export function openTagsDialog(key: string): Promise<void> {
	return openObjectDetailDialog("tags", key);
}

async function openObjectDetailDialog(kind: ObjectDetailDialogKind, key: string): Promise<void> {
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (!source) {
		return;
	}
	const details = await loadObjectDetailsForLocation(source.connectionId, source.bucket, key, kind === "tags", source);
	if (!details) {
		if (!isActiveDialogSource(getRendererActiveTab(), source)) {
			setObjectPage((current) => ({ ...current, status: OBJECT_DETAIL_DIALOG_STALE_STATUS[kind] }));
		}
		return;
	}
	setPreview(undefined);
	setDialog(objectDetailDialogState(kind, source, details));
}

/** Shown when the tab leaves an object's location while one of its dialogs is opening or being submitted. */
export const OBJECT_DETAIL_DIALOG_STALE_STATUS: Record<ObjectDetailDialogKind, string> = {
	metadata: "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
	presign: "Presign selection changed. Select the object again to create a presigned URL.",
	tags: "Tag edit selection changed. Select the object again to edit tags.",
};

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

export function objectDetailsErrorMarksBucketError(error: NormalizedError): boolean {
	return [
		"clock-skew",
		"credentials-unavailable",
		"network",
		"region-mismatch",
		"session-expired",
		"signature",
		"throttling",
		"tls",
	].includes(error.category);
}
