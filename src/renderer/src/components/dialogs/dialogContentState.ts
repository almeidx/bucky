import { downloadSelectionRoot } from "../../../../shared/modelLocalPaths.js";
import type { DownloadRequest } from "../../../../shared/types.js";
import { pluralize } from "../../formatters/countFormatters.js";
import { isSameDialogSource } from "../../state/dialogSourceComparisons.js";
import { type DialogState, type DownloadDialogState, setDialog } from "../../state/dialogStore.js";
import { areStringArraysEqual } from "../../state/dialogValueComparisons.js";
import { localDownloadPath } from "../transfers/downloadPathHelpers.js";

export type DownloadDestinationKind = NonNullable<DownloadRequest["destinationKind"]>;
export type DownloadConflictPolicy = DownloadDialogState["conflictPolicy"];

export interface DownloadConflictPolicyOption {
	label: string;
	value: DownloadConflictPolicy;
}

export interface DownloadPathLayoutOption {
	description: string;
	label: string;
}

export interface DownloadDialogModel {
	conflictPolicyOptions: DownloadConflictPolicyOption[];
	destinationDescription?: string;
	destinationPlaceholder: string;
	pathLayoutOption?: DownloadPathLayoutOption;
	showRememberDefault: boolean;
	showSaveAsFileButton: boolean;
	startButton: {
		ariaLabel: string;
		label: string;
	};
	summary: string;
}

export function downloadDialogModel(dialog: DownloadDialogState): DownloadDialogModel {
	const hasSingleObjectSelection = dialog.keys.length === 1 && dialog.prefixes.length === 0;
	const isDirectoryDestination = dialog.destinationKind === "directory";
	const selectionRoot = downloadSelectionRoot(dialog.keys, dialog.prefixes);

	return {
		conflictPolicyOptions: [
			{ value: "rename", label: "Keep both" },
			{ value: "overwrite", label: "Overwrite" },
			{ value: "skip", label: "Skip" },
		],
		destinationDescription: downloadDestinationDescription(dialog, selectionRoot),
		destinationPlaceholder: isDirectoryDestination ? "Choose a download folder" : "Choose an exact file path",
		pathLayoutOption:
			isDirectoryDestination && selectionRoot
				? {
						description: `Recreates ${selectionRoot} inside the destination.`,
						label: "Keep the full path from the bucket root",
					}
				: undefined,
		showRememberDefault: isDirectoryDestination,
		showSaveAsFileButton: hasSingleObjectSelection,
		startButton: {
			ariaLabel: "Start download",
			label: "Start",
		},
		summary: downloadSelectionSummary(dialog.keys.length, dialog.prefixes.length),
	};
}

function downloadSelectionSummary(fileCount: number, folderCount: number): string {
	const parts: string[] = [];
	if (fileCount > 0) {
		parts.push(pluralize(fileCount, "file"));
	}
	if (folderCount > 0) {
		parts.push(pluralize(folderCount, "folder"));
	}
	return parts.join(" and ");
}

function downloadDestinationDescription(dialog: DownloadDialogState, selectionRoot: string): string | undefined {
	const destination = dialog.destination.trim();
	if (!destination) {
		return undefined;
	}
	if (dialog.destinationKind === "file") {
		return "This object will be saved to the exact file path shown.";
	}
	const stripPrefix = dialog.pathLayout === "bucket" ? "" : selectionRoot;
	const [singleKey] = dialog.keys;
	if (singleKey !== undefined && dialog.keys.length === 1 && dialog.prefixes.length === 0) {
		return `Saves as ${localDownloadPath(destination, singleKey, stripPrefix)}`;
	}
	const [singlePrefix] = dialog.prefixes;
	if (singlePrefix !== undefined && dialog.prefixes.length === 1 && dialog.keys.length === 0) {
		return `Saves into ${localDownloadPath(destination, singlePrefix, stripPrefix)}/`;
	}
	return dialog.pathLayout === "bucket"
		? "Recreates each item's full bucket path inside this folder."
		: "Files are saved into this folder; folders keep their contents.";
}

type DownloadDialogFormField = keyof Pick<
	DownloadDialogState,
	"alwaysAsk" | "conflictPolicy" | "destination" | "pathLayout" | "rememberDefault"
>;

export function updateDownloadDialogField<K extends DownloadDialogFormField>(
	dialog: DownloadDialogState,
	field: K,
	value: DownloadDialogState[K],
): void {
	setDialog((current) => downloadDialogWithField(current, dialog, field, value));
}

export function downloadDialogWithField<K extends DownloadDialogFormField>(
	current: DialogState,
	expected: DownloadDialogState,
	field: K,
	value: DownloadDialogState[K],
): DialogState {
	return isSameDownloadDialogScope(current, expected) ? { ...current, [field]: value, error: undefined } : current;
}

export function isSameDownloadDialogScope(
	current: DialogState,
	expected: DownloadDialogState,
): current is DownloadDialogState {
	return (
		current.kind === "download" &&
		isSameDialogSource(current.source, expected.source) &&
		areStringArraysEqual(current.keys, expected.keys) &&
		areStringArraysEqual(current.prefixes, expected.prefixes) &&
		current.destinationKind === expected.destinationKind
	);
}
