import type { ObjectRow } from "../../../../shared/types.js";
import { calculateFolderSize } from "../../app/objects/folderSize.js";
import { copySelection } from "../../commands/clipboard.js";
import {
	buildSelectionActionAvailability,
	type SelectionActionAvailability,
} from "../../commands/selectionActionAvailability.js";
import type { ContextMenuState } from "../../state/contextMenuStore.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { FolderSizePrefixRequestState } from "../../state/requestLifecycleStore.js";
import { openMetadataDialog, openPresignDialog, openTagsDialog } from "../browser/details/objectDetails.js";
import { openFolderInNewTab } from "../browser/navigation/browserNavigation.js";
import { requestDelete } from "../browser/object-actions/delete/objectDelete.js";
import { previewObject } from "../browser/preview/objectPreview.js";
import { openRenameDialog } from "../dialogs/objectRename.js";
import { requestDownload } from "../transfers/downloadActions.js";
import { runContextMenuAction } from "./contextMenuActionRunner.js";

type SelectionContextMenuItemState = {
	disabled?: boolean;
	disabledReason?: string;
	label: string;
	pending?: boolean;
};

export type SelectionContextMenuItem = SelectionContextMenuItemState &
	(
		| { id: "open-new-tab"; prefix: string }
		| { id: "download" }
		| { id: "download-options" }
		| { id: "rename" }
		| { id: "copy-remote" }
		| { id: "calculate-size" }
		| { id: "delete" }
		| { id: "copy-keys" }
		| { id: "copy-uris" }
		| { id: "copy-public-url" }
		| { id: "preview"; objectKey: string }
		| { id: "tags"; objectKey: string }
		| { id: "metadata"; objectKey: string }
		| { id: "presign"; objectKey: string }
	);

export type SelectionContextMenuSection = readonly SelectionContextMenuItem[];

export interface SelectionContextMenuModel {
	sections: readonly SelectionContextMenuSection[];
	singleObject?: ObjectRow;
}

export function buildSelectionContextMenuModel(
	selectedRows: readonly ObjectRow[],
	input: {
		bucket?: string;
		downloadPending?: boolean;
		prefixRequests?: readonly FolderSizePrefixRequestState[];
		source?: DialogSource;
	} = {},
): SelectionContextMenuModel {
	const availability = buildSelectionActionAvailability({ rows: selectedRows, ...input });
	const copyActionSection = selectionCopyActionSection(availability);
	const objectActionRow = availability.singleObject;
	const prefixActionRow = availability.singlePrefix;
	const sections: SelectionContextMenuSection[] = [
		selectionActionSection(Boolean(input.downloadPending)),
		copyActionSection,
	];

	if (prefixActionRow) {
		sections.unshift([{ id: "open-new-tab", label: "Open in New Tab", prefix: prefixActionRow.key }]);
	}

	if (availability.folderSize) {
		sections.push([
			{
				id: "calculate-size",
				label: availability.folderSize.label,
				...(availability.folderSize.pending ? { pending: true } : {}),
				...(availability.folderSize.disabledReason ? { disabledReason: availability.folderSize.disabledReason } : {}),
			},
		]);
	}

	if (objectActionRow) {
		sections[1] = [...copyActionSection, { id: "copy-public-url", label: "Copy public URL" }];
		sections.push([
			{ id: "preview", label: "Preview", objectKey: objectActionRow.key },
			{ id: "tags", label: "Edit Tags", objectKey: objectActionRow.key },
			{ id: "metadata", label: "Rewrite metadata", objectKey: objectActionRow.key },
			{ id: "presign", label: "Create Presigned URL", objectKey: objectActionRow.key },
		]);
		sections.push([{ id: "delete", label: "Delete" }]);
		return { sections, singleObject: objectActionRow };
	}

	sections.push([{ id: "delete", label: "Delete" }]);
	return { sections };
}

function selectionActionSection(downloadPending: boolean): SelectionContextMenuSection {
	return [
		{
			id: "download",
			label: "Download",
			...(downloadPending ? { disabledReason: "Preparing…", pending: true } : {}),
		},
		{
			id: "download-options",
			label: "Download Options",
			...(downloadPending ? { disabled: true } : {}),
		},
		{ id: "rename", label: "Move selection" },
		{ id: "copy-remote", label: "Copy selection" },
	];
}

function selectionCopyActionSection(availability: SelectionActionAvailability): SelectionContextMenuSection {
	return [
		{ id: "copy-keys", label: availability.copyKeys.label },
		{
			id: "copy-uris",
			label: availability.copyUris.label,
			...(availability.copyUris.disabledReason ? { disabledReason: availability.copyUris.disabledReason } : {}),
		},
	];
}

/**
 * What choosing `item` does, for the menu it was shown in: the rows and source
 * are the ones the menu captured when it opened, and a menu whose tab has since
 * moved on reports that instead of acting.
 */
export function selectionContextMenuAction(
	item: SelectionContextMenuItem,
	menu: ContextMenuState | undefined,
): () => void {
	return () => runContextMenuAction(menu, ({ rows, source }) => runSelectionContextMenuItem(item, rows, source));
}

function runSelectionContextMenuItem(item: SelectionContextMenuItem, rows: ObjectRow[], source: DialogSource): void {
	switch (item.id) {
		case "open-new-tab": {
			const row = rows.find((candidate) => candidate.type === "prefix" && candidate.key === item.prefix);
			if (row) {
				void openFolderInNewTab(row);
			}
			break;
		}
		case "download":
			void requestDownload(false, rows, source);
			break;
		case "download-options":
			void requestDownload(true, rows, source);
			break;
		case "rename":
			openRenameDialog(rows, source);
			break;
		case "copy-remote":
			openRenameDialog(rows, source, "copy");
			break;
		case "calculate-size":
			void calculateFolderSize(rows, source);
			break;
		case "delete":
			void requestDelete(rows, source);
			break;
		case "copy-keys":
			void copySelection("key", rows, source);
			break;
		case "copy-public-url":
			void copySelection("public-url", rows, source);
			break;
		case "copy-uris":
			void copySelection("uri", rows, source);
			break;
		case "preview":
			void previewObject(item.objectKey);
			break;
		case "tags":
			void openTagsDialog(item.objectKey);
			break;
		case "metadata":
			void openMetadataDialog(item.objectKey);
			break;
		case "presign":
			void openPresignDialog(item.objectKey);
			break;
	}
}
