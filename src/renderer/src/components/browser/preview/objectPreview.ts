import { buckyApi } from "../../../app/buckyApi.js";
import { nextRequestId } from "../../../app/request-guards/requestGuards.js";
import { isObjectKeyDeletedByRequest } from "../../../app/state/appCollectionState.js";
import { normalizedProviderError, userActionErrorMessage } from "../../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../../state/appSession.js";
import { dialogSourceFromTab, isActiveDialogSource } from "../../../state/dialogSources.js";
import { isObjectPreviewOpen, setPreview, setPreviewTarget } from "../../../state/objectDetailsStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { isPreviewRequestOpen, setPreviewRequest } from "../../../state/requestLifecycleStore.js";
import { loadObjectDetailsForLocation } from "../details/objectDetails.js";

interface PreviewFetch {
	requestId: string;
	key: string;
	canceled: boolean;
}

// The preview fetch whose result may still be shown. A newer preview replaces
// it; closing the overlay or deleting its object drops it.
let currentFetch: PreviewFetch | undefined;

onAppSessionReset(() => {
	currentFetch = undefined;
});

export async function previewObject(key: string): Promise<void> {
	const source = dialogSourceFromTab(getRendererActiveTab());
	if (!source) {
		return;
	}
	const details = await loadObjectDetailsForLocation(source.connectionId, source.bucket, key, false, source);
	if (!details) {
		if (!isActiveDialogSource(getRendererActiveTab(), source)) {
			setObjectPage((current) => ({
				...current,
				status: "Preview selection changed. Select the object again to preview it.",
			}));
		}
		return;
	}

	const fetch: PreviewFetch = { requestId: nextRequestId("preview"), key: details.key, canceled: false };
	currentFetch = fetch;
	setPreview(undefined);
	setPreviewTarget({ key: fetch.key, source });
	setPreviewRequest({ requestId: fetch.requestId, key: fetch.key, canceling: false });
	const shouldApplyResult = () =>
		currentFetch === fetch && !fetch.canceled && isActiveDialogSource(getRendererActiveTab(), source);

	try {
		const result = await buckyApi().preview({
			connectionId: source.connectionId,
			bucket: source.bucket,
			key: fetch.key,
			requestId: fetch.requestId,
		});
		if (shouldApplyResult()) {
			setPreview(result);
		}
	} catch (error) {
		if (shouldApplyResult()) {
			setPreview({
				kind: "error",
				title: fetch.key,
				bytesFetched: 0,
				message:
					normalizedProviderError(error)?.message ?? (error instanceof Error ? error.message : "Preview failed."),
			});
		}
	} finally {
		if (currentFetch === fetch) {
			currentFetch = undefined;
			setPreviewRequest(undefined);
		}
	}
}

export function cancelPreview(): void {
	const fetch = currentFetch;
	if (!fetch) {
		return;
	}
	fetch.canceled = true;
	void cancelPreviewFetch(fetch.requestId);
	setPreviewRequest(undefined);
	setPreview({
		kind: "error",
		title: fetch.key,
		bytesFetched: 0,
		message: "Preview canceled.",
	});
}

export function closePreviewOverlay(): void {
	dropCurrentFetch();
	setPreviewRequest(undefined);
	setPreview(undefined);
}

// The rendered overlay can outlive the store flags (a cleared preview stays on
// screen until React removes the dialog), so it is checked as well.
export function isPreviewOverlayOpen(): boolean {
	return isObjectPreviewOpen() || isPreviewRequestOpen() || Boolean(document.querySelector("[data-preview-overlay]"));
}

export function clearDeletedPreviewState(keys: ReadonlySet<string>, prefixes: readonly string[]): void {
	setPreview((current) =>
		current && isObjectKeyDeletedByRequest(current.title, keys, prefixes) ? undefined : current,
	);
	setPreviewRequest((current) =>
		current && isObjectKeyDeletedByRequest(current.key, keys, prefixes) ? undefined : current,
	);
	setPreviewTarget((current) =>
		current && isObjectKeyDeletedByRequest(current.key, keys, prefixes) ? undefined : current,
	);
	if (currentFetch && isObjectKeyDeletedByRequest(currentFetch.key, keys, prefixes)) {
		dropCurrentFetch();
	}
}

function dropCurrentFetch(): void {
	const fetch = currentFetch;
	if (!fetch) {
		return;
	}
	fetch.canceled = true;
	currentFetch = undefined;
	void cancelPreviewFetch(fetch.requestId);
}

async function cancelPreviewFetch(requestId: string): Promise<void> {
	try {
		await buckyApi().cancelPreviewRequest(requestId);
	} catch (error) {
		setObjectPage((current) => ({
			...current,
			status: `Cancel preview failed: ${userActionErrorMessage(error)}`,
		}));
	}
}
