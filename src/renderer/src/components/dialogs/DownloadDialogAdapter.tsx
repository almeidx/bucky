import type { ReactElement } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { DownloadDialog } from "./DownloadDialog.js";
import type { ActiveDialogState, DialogRendererProps } from "./DialogRenderer.types.js";
import { downloadDialogModel } from "./dialogContentState.js";
import { updateDownloadDialogField } from "./downloadDialogAdapterState.js";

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
