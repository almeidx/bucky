import type { BuckyApi } from "../../../../preload/api.js";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import { metadataRewriteRestoreWarning } from "../../../../shared/modelMetadata.js";
import { buckyApi } from "../../app/buckyApi.js";
import { normalizedProviderError, userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { isSameMetadataDialog, isSameTagsDialog } from "../../state/dialogObjectComparisons.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { type DialogState, getDialogState, type MetadataDialogState, setDialog } from "../../state/dialogStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { parseKeyValueLines } from "./keyValueDialogState.js";
import {
	metadataDialogHasChanges,
	metadataDialogHasDuplicateUserMetadata,
	metadataDialogHasInvalidUserMetadata,
} from "./metadataRewriteValidationState.js";
import { metadataValuesFromDialog } from "./metadataRewriteValues.js";
import { tagDialogHasChanges, tagDialogWarnings } from "./tagDialogState.js";

// Submit actions of the dialogs opened on one object of a tab's listing: metadata
// rewrite, tag edit and presigned URL. A submission is abandoned, and its dialog
// closed, once the tab no longer shows the listing the dialog was opened from.

type MetadataRewriteRequest = Parameters<BuckyApi["startMetadataRewrite"]>[0];
type PresignRequest = Parameters<BuckyApi["presign"]>[0];
type PresignDialogState = Extract<DialogState, { kind: "presign" }>;

interface SubmittedDialog {
	source: DialogSource;
	/** Whether `current` is the dialog the submission was read from. */
	isSubmittedDialog: (current: DialogState) => boolean;
	staleStatus: string;
}

/** A queued edit of one object, as entered in its dialog. */
interface ObjectEdit<Request> extends SubmittedDialog {
	kind: "metadata" | "tags";
	/** Undefined when the dialog holds nothing valid to submit. */
	request: Request | undefined;
	start: (request: Request) => Promise<unknown>;
	failureLabel: string;
}

export async function confirmMetadata(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "metadata") {
		return;
	}
	await startObjectEdit({
		kind: "metadata",
		source: dialog.source,
		isSubmittedDialog: (current) => isSameMetadataDialog(current, dialog),
		staleStatus: "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
		request: metadataRewriteRequest(dialog),
		start: (request) => buckyApi().startMetadataRewrite(request),
		failureLabel: "Metadata rewrite start failed",
	});
}

export async function confirmTags(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "tags") {
		return;
	}
	const { source, key, tags, original } = dialog;
	const submittable = tagDialogWarnings(tags).length === 0 && tagDialogHasChanges(tags, original);
	await startObjectEdit({
		kind: "tags",
		source,
		isSubmittedDialog: (current) => isSameTagsDialog(current, source, key, tags, original),
		staleStatus: "Tag edit selection changed. Select the object again to edit tags.",
		request: submittable
			? { connectionId: source.connectionId, bucket: source.bucket, key, tags: parseKeyValueLines(tags) }
			: undefined,
		start: (request) => buckyApi().startTagEdit(request),
		failureLabel: "Tag edit start failed",
	});
}

let latestPresignRequestRevision = 0;
onAppSessionReset(() => {
	latestPresignRequestRevision = 0;
});

export async function confirmPresign(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "presign") {
		return;
	}
	const { source } = dialog;
	const submitted: SubmittedDialog = {
		source,
		isSubmittedDialog: (current) => current.kind === "presign" && isSameDialogSource(current.source, source),
		staleStatus: "Presign selection changed. Select the object again to create a presigned URL.",
	};
	if (abandonIfSourceInactive(submitted)) {
		return;
	}
	const request = presignRequest(dialog);
	const requestRevision = ++latestPresignRequestRevision;
	// The dialog stays open with its fields editable while the URL is generated, so the
	// outcome only belongs to it while it still shows this request's values and no newer
	// request has claimed it.
	const ownsDialog = (current: DialogState): current is PresignDialogState =>
		isPresignRequestDialog(current, source, request) && current.requestRevision === requestRevision;
	setDialog((current) =>
		isPresignRequestDialog(current, source, request)
			? { ...current, error: undefined, requestRevision, result: undefined }
			: current,
	);
	if (!ownsDialog(getDialogState())) {
		return;
	}
	try {
		const result = await buckyApi().presign(request);
		if (abandonIfSourceInactive(submitted)) {
			return;
		}
		setDialog((current) => (ownsDialog(current) ? { ...current, error: undefined, result } : current));
	} catch (error) {
		if (abandonIfSourceInactive(submitted) || !ownsDialog(getDialogState())) {
			return;
		}
		const failure =
			normalizedProviderError(error)?.message ??
			(error instanceof Error ? error.message : "Presigned URL generation failed.");
		setDialog((current) => (ownsDialog(current) ? { ...current, error: failure, result: undefined } : current));
		setObjectPage((current) => ({ ...current, status: failure }));
	}
}

async function startObjectEdit<Request>(edit: ObjectEdit<Request>): Promise<void> {
	if (abandonIfSourceInactive(edit) || edit.request === undefined) {
		return;
	}
	try {
		await edit.start(edit.request);
		setDialog((current) => (edit.isSubmittedDialog(current) ? { kind: "none" } : current));
	} catch (error) {
		if (abandonIfSourceInactive(edit)) {
			return;
		}
		const failure = `${edit.failureLabel}: ${userActionErrorMessage(error)}`;
		setDialog((current) => (current.kind === edit.kind ? { ...current, error: failure } : current));
		setObjectPage((current) => ({ ...current, status: failure }));
	}
}

function abandonIfSourceInactive({ source, isSubmittedDialog, staleStatus }: SubmittedDialog): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), source)) {
		return false;
	}
	setDialog((current) => (isSubmittedDialog(current) ? { kind: "none" } : current));
	setObjectPage((current) => ({ ...current, status: staleStatus }));
	return true;
}

function metadataRewriteRequest(dialog: MetadataDialogState): MetadataRewriteRequest | undefined {
	if (
		metadataRewriteRestoreWarning(dialog.storageClass) ||
		metadataDialogHasInvalidUserMetadata(dialog) ||
		metadataDialogHasDuplicateUserMetadata(dialog) ||
		!metadataDialogHasChanges(dialog)
	) {
		return undefined;
	}
	const metadata = metadataValuesFromDialog(dialog);
	return {
		connectionId: dialog.source.connectionId,
		bucket: dialog.source.bucket,
		key: dialog.key,
		...(dialog.storageClass ? { storageClass: dialog.storageClass } : {}),
		contentType: metadata.contentType,
		contentDisposition: metadata.contentDisposition,
		contentEncoding: metadata.contentEncoding,
		cacheControl: metadata.cacheControl,
		userMetadata: metadata.userMetadata,
	};
}

function presignRequest(dialog: PresignDialogState): PresignRequest {
	return {
		connectionId: dialog.source.connectionId,
		bucket: dialog.source.bucket,
		key: dialog.key,
		expiresInSeconds: boundedPresignExpiry(dialog.expires),
		filename: dialog.filename.trim() || undefined,
	};
}

function boundedPresignExpiry(value: number): number {
	if (!Number.isFinite(value)) {
		return DEFAULT_PRESIGN_SECONDS;
	}
	return Math.max(1, Math.min(Math.floor(value), MAX_SIGV4_PRESIGN_SECONDS));
}

/** Whether `current` is a presign dialog for `source` whose fields still produce `request`. */
function isPresignRequestDialog(
	current: DialogState,
	source: DialogSource,
	request: PresignRequest,
): current is PresignDialogState {
	if (current.kind !== "presign" || !isSameDialogSource(current.source, source)) {
		return false;
	}
	const currentRequest = presignRequest(current);
	return (
		currentRequest.key === request.key &&
		currentRequest.expiresInSeconds === request.expiresInSeconds &&
		currentRequest.filename === request.filename
	);
}
