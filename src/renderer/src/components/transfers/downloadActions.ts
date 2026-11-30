import { downloadSelectionRoot } from "../../../../shared/modelLocalPaths.js";
import type { DownloadRequest, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import { isSameDownloadDialog } from "../../state/dialogSourceComparisons.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
import { getDialogState, setDialog, type DialogState, type DownloadDialogState } from "../../state/dialogStore.js";
import { setObjectPage, type ObjectPageState } from "../../state/objectPageStore.js";
import { getActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import {
	applyDownloadPreferencesSnapshot,
	getRendererActiveTab,
	getRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { getDownloadAttempt, type DownloadAttemptState } from "../../state/requestLifecycleStore.js";
import {
	advanceDownloadAttempt,
	beginDownloadAttempt,
	DOWNLOAD_START_BUTTON_ID,
	finishDownloadAttempt,
	restoreDownloadAttemptFocus,
} from "./downloadAttemptLifecycle.js";
import { localDownloadPath, suggestedDownloadFilePath } from "./downloadPathHelpers.js";

export type DownloadDestinationKind = DownloadDialogState["destinationKind"];

type DownloadConfig = RendererSnapshot["config"];

const DESTINATION_PICKER_BUTTON_IDS: Record<DownloadDestinationKind, string> = {
	directory: "download-browse-directory",
	file: "download-save-as-file",
};

/**
 * Starts a download of `rows` (default: the active selection) from `source`
 * (default: the active tab). A single object with a stored default folder and
 * a free target path starts immediately; everything else opens the download
 * dialog.
 */
export async function requestDownload(forceOptions = false, rows?: ObjectRow[], source?: DialogSource): Promise<void> {
	if (getDownloadAttempt()) {
		return;
	}
	const target = getActiveObjectSelection();
	const requestedSource = source ?? dialogSourceFromTab(target.activeTab);
	if (!requestedSource) {
		return;
	}
	const selection = downloadSelectionFromRows(rows ?? target.selectedRows);
	if (!selection) {
		return;
	}
	const config = getRendererSnapshot()?.config;
	const intent = initialDownloadRequestIntent({
		alwaysAskDownloadDirectory: config?.alwaysAskDownloadDirectory,
		defaultDestination: config?.defaultDownloadDirectory ?? "",
		forceOptions,
		selection,
		source: requestedSource,
	});
	if (intent.kind === "open-dialog") {
		setDialog(intent.dialog);
		return;
	}
	const attempt = beginDownloadAttempt("checking-target");
	if (!attempt) {
		return;
	}
	try {
		let targetExists: boolean;
		try {
			targetExists = await buckyApi().localPathExists(intent.targetPath);
		} catch (error) {
			if (!closeStaleDownloadDialog(requestedSource)) {
				setDialog({ ...intent.optionsDialog, error: downloadFailureStatus("target check", error) });
			}
			return;
		}
		if (closeStaleDownloadDialog(requestedSource)) {
			return;
		}
		if (targetExists) {
			setDialog(intent.optionsDialog);
			return;
		}
		advanceDownloadAttempt(attempt, "starting");
		try {
			await buckyApi().startDownload(intent.startRequest);
		} catch (error) {
			if (!closeStaleDownloadDialog(requestedSource)) {
				setDialog({ ...intent.optionsDialog, error: downloadFailureStatus("start", error) });
			}
		}
	} finally {
		finishDownloadAttempt(attempt);
	}
}

/** Starts the download configured in the open download dialog, asking for a destination when it has none. */
export async function confirmDownload(): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "download") {
		return;
	}
	const attempt = beginDownloadAttempt("starting");
	if (!attempt) {
		return;
	}
	const config = getRendererSnapshot()?.config;
	try {
		const destination = await resolveConfirmedDestination(dialog, attempt, config?.defaultDownloadDirectory);
		if (destination !== undefined) {
			await startConfirmedDownload(dialog, attempt, destination, config);
		}
	} finally {
		finishDownloadAttempt(attempt);
		restoreDownloadAttemptFocus(DOWNLOAD_START_BUTTON_ID);
	}
}

async function resolveConfirmedDestination(
	dialog: DownloadDialogState,
	attempt: DownloadAttemptState,
	defaultDownloadDirectory: string | undefined,
): Promise<string | undefined> {
	if (closeStaleDownloadDialog(dialog.source)) {
		return undefined;
	}
	const intent = downloadConfirmationDestinationIntent(dialog, defaultDownloadDirectory);
	if (intent.kind === "selected") {
		return intent.destination;
	}
	let selected: string | undefined;
	try {
		advanceDownloadAttempt(attempt, intent.kind === "choose-file" ? "choosing-file" : "choosing-directory");
		selected =
			intent.kind === "choose-file"
				? await buckyApi().chooseSavePath(intent.defaultPath)
				: await buckyApi().chooseDirectory(intent.defaultDirectory);
	} catch (error) {
		if (!closeStaleDownloadDialog(dialog.source)) {
			showDownloadDialogFailure(dialog, downloadFailureStatus("destination selection", error));
		}
		return undefined;
	}
	if (closeStaleDownloadDialog(dialog.source)) {
		return undefined;
	}
	return selected || undefined;
}

async function startConfirmedDownload(
	dialog: DownloadDialogState,
	attempt: DownloadAttemptState,
	destination: string,
	config: DownloadConfig | undefined,
): Promise<void> {
	const preferences = downloadConfirmationPreferencesUpdate({
		alwaysAskDownloadDirectory: config?.alwaysAskDownloadDirectory,
		defaultDownloadDirectory: config?.defaultDownloadDirectory,
		destination,
		dialog,
	});
	if (preferences) {
		try {
			advanceDownloadAttempt(attempt, "saving-preferences");
			const next = await buckyApi().setDownloadPreferences(
				preferences.defaultDownloadDirectory,
				preferences.alwaysAskDownloadDirectory,
			);
			applyDownloadPreferencesSnapshot(next);
			if (closeStaleDownloadDialogAfterSnapshot(dialog, next)) {
				return;
			}
		} catch (error) {
			if (!closeStaleDownloadDialogFor(dialog)) {
				showDownloadDialogFailure(dialog, downloadFailureStatus("preference save", error));
			}
			return;
		}
	}
	try {
		advanceDownloadAttempt(attempt, "starting");
		await buckyApi().startDownload(downloadConfirmationStartRequest(dialog, destination));
		closeDownloadDialog(dialog);
	} catch (error) {
		if (!closeStaleDownloadDialogFor(dialog)) {
			showDownloadDialogFailure(dialog, downloadFailureStatus("start", error));
		}
	}
}

/**
 * Opens the folder picker, or the save-as picker for a single-object download,
 * and records the choice in the open download dialog.
 */
export async function chooseDownloadDestination(kind: DownloadDestinationKind): Promise<void> {
	const dialog = getDialogState();
	if (dialog.kind !== "download") {
		return;
	}
	if (kind === "file" && (dialog.keys.length !== 1 || dialog.prefixes.length > 0)) {
		return;
	}
	const attempt = beginDownloadAttempt(kind === "file" ? "choosing-file" : "choosing-directory");
	if (!attempt) {
		return;
	}
	try {
		const defaultDownloadDirectory = getRendererSnapshot()?.config.defaultDownloadDirectory;
		const destination =
			kind === "file"
				? await buckyApi().chooseSavePath(downloadFilePickerDefault(dialog, defaultDownloadDirectory))
				: await buckyApi().chooseDirectory(downloadDirectoryPickerDefault(dialog, defaultDownloadDirectory));
		if (closeStaleDownloadDialog(dialog.source)) {
			return;
		}
		if (destination) {
			setDialog((current) => selectedDownloadDestinationDialog(current, dialog, destination, kind));
		}
	} catch (error) {
		if (!closeStaleDownloadDialog(dialog.source)) {
			showDownloadDialogFailure(dialog, downloadFailureStatus("destination selection", error));
		}
	} finally {
		finishDownloadAttempt(attempt);
		restoreDownloadAttemptFocus(DESTINATION_PICKER_BUTTON_IDS[kind]);
	}
}

// Stale guards: a download belongs to the tab location it was requested from.
// Once the active tab no longer shows that location, the dialog closes and the
// object page says why instead of the download continuing against a view the
// user has left.

export const STALE_DOWNLOAD_SELECTION_STATUS =
	"Download selection changed. Select the items again to start a download.";

function closeStaleDownloadDialog(source: DialogSource): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), source)) {
		return false;
	}
	setDialog((current) => closeDownloadDialogForSource(current, source));
	setObjectPage(staleDownloadSelectionObjectPage);
	return true;
}

function closeStaleDownloadDialogFor(dialog: DownloadDialogState): boolean {
	if (isActiveDialogSource(getRendererActiveTab(), dialog.source)) {
		return false;
	}
	closeDownloadDialog(dialog);
	setObjectPage(staleDownloadSelectionObjectPage);
	return true;
}

/** Also stale when the snapshot a save returned shows the user moved away while it was in flight. */
function closeStaleDownloadDialogAfterSnapshot(dialog: DownloadDialogState, snapshot: RendererSnapshot): boolean {
	if (
		isActiveDialogSource(getRendererActiveTab(), dialog.source) &&
		isActiveDialogSourceInState(snapshot.state, dialog.source)
	) {
		return false;
	}
	closeDownloadDialog(dialog);
	setObjectPage(staleDownloadSelectionObjectPage);
	return true;
}

function closeDownloadDialog(dialog: DownloadDialogState): void {
	setDialog((current) => closeMatchingDownloadDialog(current, dialog));
}

function showDownloadDialogFailure(dialog: DownloadDialogState, failure: string): void {
	setDialog((current) => failedDownloadDialog(current, dialog, failure));
}

export function closeMatchingDownloadDialog(current: DialogState, downloadDialog: DownloadDialogState): DialogState {
	return isSameDownloadDialog(current, downloadDialog) ? { kind: "none" } : current;
}

export function closeDownloadDialogForSource(current: DialogState, source: DialogSource): DialogState {
	return current.kind === "download" && isSameDialogSource(current.source, source) ? { kind: "none" } : current;
}

export function staleDownloadSelectionObjectPage(current: ObjectPageState): ObjectPageState {
	return {
		...current,
		status: STALE_DOWNLOAD_SELECTION_STATUS,
	};
}

export function downloadFailureStatus(
	step: "destination selection" | "preference save" | "start" | "target check",
	error: unknown,
): string {
	return `Download ${step} failed: ${userActionErrorMessage(error)}`;
}

// Request: what a download request does before any dialog is confirmed.

export interface DownloadSelection {
	keys: string[];
	prefixes: string[];
}

export function downloadSelectionFromRows(rows: readonly ObjectRow[]): DownloadSelection | undefined {
	const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
	const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
	return keys.length === 0 && prefixes.length === 0 ? undefined : { keys, prefixes };
}

export type DownloadRequestIntent =
	| { kind: "open-dialog"; dialog: DownloadDialogState }
	| {
			kind: "check-target";
			optionsDialog: DownloadDialogState;
			startRequest: DownloadRequest;
			targetPath: string;
	  };

export function initialDownloadRequestIntent({
	alwaysAskDownloadDirectory = false,
	defaultDestination,
	forceOptions = false,
	selection,
	source,
}: {
	alwaysAskDownloadDirectory?: boolean;
	defaultDestination: string;
	forceOptions?: boolean;
	selection: DownloadSelection;
	source: DialogSource;
}): DownloadRequestIntent {
	if (defaultDestination && !alwaysAskDownloadDirectory && !forceOptions) {
		const optionsDialog = downloadOptionsDialogState(selection, source, defaultDestination);
		if (selection.keys.length !== 1 || selection.prefixes.length > 0) {
			return { kind: "open-dialog", dialog: optionsDialog };
		}
		const [singleKey] = selection.keys;
		return {
			kind: "check-target",
			optionsDialog,
			startRequest: defaultDownloadStartRequest(selection, source, defaultDestination),
			targetPath: localDownloadPath(
				defaultDestination,
				singleKey!,
				downloadSelectionRoot(selection.keys, selection.prefixes),
			),
		};
	}
	return {
		kind: "open-dialog",
		dialog: downloadDialogState({
			alwaysAsk: alwaysAskDownloadDirectory,
			defaultDestination,
			selection,
			source,
		}),
	};
}

export function defaultDownloadStartRequest(
	selection: DownloadSelection,
	source: DialogSource,
	defaultDestination: string,
): DownloadRequest {
	return {
		connectionId: source.connectionId,
		bucket: source.bucket,
		keys: selection.keys,
		prefixes: selection.prefixes,
		destination: defaultDestination,
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "ask",
	};
}

export function downloadDialogState({
	alwaysAsk,
	defaultDestination,
	selection,
	source,
}: {
	alwaysAsk: boolean;
	defaultDestination: string;
	selection: DownloadSelection;
	source: DialogSource;
}): DownloadDialogState {
	return {
		kind: "download",
		keys: selection.keys,
		prefixes: selection.prefixes,
		source,
		destination: defaultDestination,
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: !defaultDestination,
		alwaysAsk,
	};
}

export function downloadOptionsDialogState(
	selection: DownloadSelection,
	source: DialogSource,
	defaultDestination: string,
): DownloadDialogState {
	return {
		...downloadDialogState({
			alwaysAsk: false,
			defaultDestination,
			selection,
			source,
		}),
		rememberDefault: false,
	};
}

// Confirmation: what confirming the download dialog resolves to.

export type DownloadConfirmationDestinationIntent =
	| { kind: "selected"; destination: string }
	| { defaultDirectory?: string; kind: "choose-directory" }
	| { defaultPath: string; kind: "choose-file" };

export function downloadConfirmationDestinationIntent(
	dialog: DownloadDialogState,
	defaultDownloadDirectory?: string,
): DownloadConfirmationDestinationIntent {
	const destination = dialog.destination.trim();
	if (destination) {
		return { kind: "selected", destination };
	}
	if (dialog.destinationKind === "file") {
		return {
			defaultPath: suggestedDownloadFilePath(defaultDownloadDirectory ?? "", dialog.keys[0] ?? "download", "directory"),
			kind: "choose-file",
		};
	}
	return { defaultDirectory: defaultDownloadDirectory, kind: "choose-directory" };
}

export function downloadConfirmationPreferencesUpdate({
	alwaysAskDownloadDirectory = false,
	defaultDownloadDirectory,
	destination,
	dialog,
}: {
	alwaysAskDownloadDirectory?: boolean;
	defaultDownloadDirectory?: string;
	destination: string;
	dialog: DownloadDialogState;
}): { alwaysAskDownloadDirectory: boolean; defaultDownloadDirectory?: string } | undefined {
	const shouldStoreDestination = dialog.destinationKind === "directory" && dialog.rememberDefault;
	const alwaysAskChanged = dialog.alwaysAsk !== alwaysAskDownloadDirectory;
	if (!shouldStoreDestination && !alwaysAskChanged) {
		return undefined;
	}
	return {
		alwaysAskDownloadDirectory: dialog.alwaysAsk,
		defaultDownloadDirectory: shouldStoreDestination ? destination : defaultDownloadDirectory,
	};
}

export function downloadConfirmationStartRequest(dialog: DownloadDialogState, destination: string): DownloadRequest {
	return {
		connectionId: dialog.source.connectionId,
		bucket: dialog.source.bucket,
		keys: dialog.keys,
		prefixes: dialog.prefixes,
		destination,
		destinationKind: dialog.destinationKind,
		pathLayout: dialog.pathLayout,
		conflictPolicy: dialog.conflictPolicy,
	};
}

// Destination pickers: defaults offered to the picker and the dialog a pick produces.

export function downloadDirectoryPickerDefault(
	dialog: DownloadDialogState,
	defaultDownloadDirectory?: string,
): string | undefined {
	return dialog.destination || defaultDownloadDirectory;
}

export function downloadFilePickerDefault(dialog: DownloadDialogState, defaultDownloadDirectory?: string): string {
	return suggestedDownloadFilePath(
		dialog.destinationKind === "file" ? dialog.destination : dialog.destination || defaultDownloadDirectory || "",
		dialog.keys[0] ?? "download",
		dialog.destinationKind,
	);
}

/** A picked file is an exact path for this download only, so it is never remembered as the default folder. */
export function selectedDownloadDestinationDialog(
	current: DialogState,
	expected: DownloadDialogState,
	destination: string,
	kind: DownloadDestinationKind,
): DialogState {
	if (current.kind !== "download" || !isSameDownloadDialog(current, expected)) {
		return current;
	}
	return {
		...current,
		destination,
		destinationKind: kind,
		error: undefined,
		...(kind === "file" && { rememberDefault: false }),
	};
}

function failedDownloadDialog(current: DialogState, expected: DownloadDialogState, error: string): DialogState {
	return isSameDownloadDialog(current, expected) ? { ...expected, error } : current;
}
