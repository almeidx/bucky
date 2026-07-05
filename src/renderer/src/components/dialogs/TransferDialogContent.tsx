import type { ReactElement } from "react";
import type { TransferDialogState } from "../../state/dialogState.js";
import { DownloadDialogAdapter, UploadDialogAdapter } from "./DialogContentAdapters.js";
import type { TransferDialogContentProps as TransferDialogActions } from "./DialogRenderer.types.js";
import { assertNever } from "./dialogContentExhaustive.js";

interface TransferDialogContentProps {
  dialog: TransferDialogState;
  props: TransferDialogActions;
}

export function TransferDialogContent({ dialog, props }: TransferDialogContentProps): ReactElement {
  const { setDialog } = props;
  switch (dialog.kind) {
    case "download":
      return (
        <DownloadDialogAdapter
          dialog={dialog}
          setDialog={setDialog}
          chooseDownloadDestination={props.chooseDownloadDestination}
          chooseDownloadFileDestination={props.chooseDownloadFileDestination}
          confirmDownload={props.confirmDownload}
        />
      );
    case "upload":
      return (
        <UploadDialogAdapter
          dialog={dialog}
          setDialog={setDialog}
          confirmUpload={props.confirmUpload}
        />
      );
  }
  return assertNever(dialog);
}
