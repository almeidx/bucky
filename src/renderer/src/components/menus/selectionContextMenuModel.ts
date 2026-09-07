import type { ObjectRow } from "../../../../shared/types.js";
import {
  buildSelectionActionAvailability,
  type SelectionActionAvailability,
} from "../../commands/selectionActionAvailability.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { FolderSizePrefixRequestState } from "../../state/requestLifecycleStore.js";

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
    sections.unshift([
      { id: "open-new-tab", label: "Open in New Tab", prefix: prefixActionRow.key },
    ]);
  }

  if (availability.folderSize) {
    sections.push([
      {
        id: "calculate-size",
        label: availability.folderSize.label,
        ...(availability.folderSize.pending ? { pending: true } : {}),
        ...(availability.folderSize.disabledReason
          ? { disabledReason: availability.folderSize.disabledReason }
          : {}),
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

function selectionCopyActionSection(
  availability: SelectionActionAvailability,
): SelectionContextMenuSection {
  return [
    { id: "copy-keys", label: availability.copyKeys.label },
    {
      id: "copy-uris",
      label: availability.copyUris.label,
      ...(availability.copyUris.disabledReason
        ? { disabledReason: availability.copyUris.disabledReason }
        : {}),
    },
  ];
}
