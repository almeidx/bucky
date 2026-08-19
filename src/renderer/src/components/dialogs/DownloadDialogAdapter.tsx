import { type ReactElement } from "react";
import { isSameDialogSource } from "../../state/dialogSourceComparisons.js";
import { type DialogState, type DialogStateUpdater } from "../../state/dialogStore.js";
import { areStringArraysEqual } from "../../state/dialogValueComparisons.js";
import { type ActiveDialogState, type DialogRendererProps } from "./DialogRenderer.types.js";
import { DownloadDialog } from "./DownloadDialog.js";
import { downloadDialogModel } from "./dialogContentState.js";

type DownloadDialogState = Extract<ActiveDialogState, { kind: "download" }>;

interface DownloadDialogAdapterProps {
  dialog: DownloadDialogState;
  setDialog(value: DialogStateUpdater): void;
  chooseDownloadDestination: DialogRendererProps["chooseDownloadDestination"];
  chooseDownloadFileDestination: DialogRendererProps["chooseDownloadFileDestination"];
  confirmDownload: DialogRendererProps["confirmDownload"];
}

export function DownloadDialogAdapter({
  dialog,
  setDialog,
  chooseDownloadDestination,
  chooseDownloadFileDestination,
  confirmDownload,
}: DownloadDialogAdapterProps): ReactElement {
  const model = downloadDialogModel(dialog);

  return (
    <DownloadDialog
      alwaysAsk={dialog.alwaysAsk}
      conflictPolicy={dialog.conflictPolicy}
      destination={dialog.destination}
      error={dialog.error}
      model={model}
      rememberDefault={dialog.rememberDefault}
      chooseDestination={chooseDownloadDestination}
      chooseFileDestination={chooseDownloadFileDestination}
      confirmDownload={confirmDownload}
      onAlwaysAskChange={(alwaysAsk) =>
        updateDownloadDialogField(setDialog, dialog, "alwaysAsk", alwaysAsk)
      }
      onConflictPolicyChange={(conflictPolicy) =>
        updateDownloadDialogField(setDialog, dialog, "conflictPolicy", conflictPolicy)
      }
      onDestinationChange={(destination) =>
        updateDownloadDialogField(setDialog, dialog, "destination", destination)
      }
      onRememberDefaultChange={(rememberDefault) =>
        updateDownloadDialogField(setDialog, dialog, "rememberDefault", rememberDefault)
      }
    />
  );
}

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
