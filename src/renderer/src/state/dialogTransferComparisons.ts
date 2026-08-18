import type { DialogState, DownloadDialogState, UploadDialogState } from "./dialogState.js";
import { isSameDialogSource } from "./dialogSourceBaseComparisons.js";
import { areStringArraysEqual } from "./dialogValueComparisons.js";

export function isSameDownloadDialog(dialog: DialogState, expected: DownloadDialogState): boolean {
  return (
    dialog.kind === "download" &&
    isSameDialogSource(dialog.source, expected.source) &&
    areStringArraysEqual(dialog.keys, expected.keys) &&
    areStringArraysEqual(dialog.prefixes, expected.prefixes) &&
    dialog.destination === expected.destination &&
    dialog.destinationKind === expected.destinationKind &&
    dialog.conflictPolicy === expected.conflictPolicy &&
    dialog.rememberDefault === expected.rememberDefault &&
    dialog.alwaysAsk === expected.alwaysAsk
  );
}

export function isSameUploadDialog(dialog: DialogState, expected: UploadDialogState): boolean {
  return (
    dialog.kind === "upload" &&
    isSameDialogSource(dialog.source, expected.source) &&
    dialog.entries.length === expected.entries.length &&
    dialog.entries.every(
      (entry, index) =>
        entry.path === expected.entries[index]?.path &&
        entry.kind === expected.entries[index]?.kind,
    ) &&
    dialog.prefix === expected.prefix &&
    dialog.conflictPolicy === expected.conflictPolicy
  );
}
