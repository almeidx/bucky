import type {
  DialogState,
  DialogStateUpdater,
  DownloadDialogState,
} from "../../state/dialogStore.js";
import { isSameDialogSource } from "../../state/dialogSourceComparisons.js";
import { areStringArraysEqual } from "../../state/dialogValueComparisons.js";

export type DownloadDialogFormField = keyof Pick<
  DownloadDialogState,
  "alwaysAsk" | "conflictPolicy" | "destination" | "rememberDefault"
>;

export function updateDownloadDialogField<K extends DownloadDialogFormField>(
  setDialog: (value: DialogStateUpdater) => void,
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
  return isSameDownloadDialogScope(current, expected)
    ? { ...current, [field]: value, error: undefined }
    : current;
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
