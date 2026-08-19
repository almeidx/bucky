import { type ReactElement } from "react";
import { type LoadDialogState, type TransferDialogState } from "../../state/dialogState.js";
import { ConnectionScopedDialogContent } from "./ConnectionScopedDialogContent.js";
import {
  DownloadDialogAdapter,
  RowCeilingDialogAdapter,
  UploadDialogAdapter,
} from "./DialogContentAdapters.js";
import {
  type ActiveDialogState,
  type DialogRendererContentProps,
  type LoadDialogContentProps as LoadDialogActions,
  type TransferDialogContentProps as TransferDialogActions,
} from "./DialogRenderer.types.js";
import { LoadAllDialog } from "./LoadAllDialog.js";
import { ObjectDialogContent } from "./ObjectDialogContent.js";
import { assertNever } from "./dialogContentExhaustive.js";

interface DialogContentProps {
  dialog: ActiveDialogState;
  props: DialogRendererContentProps;
}

export function DialogContent({ dialog, props }: DialogContentProps): ReactElement {
  switch (dialog.kind) {
    case "connection":
    case "confirm-remove-connection":
    case "confirm-delete-bucket":
    case "manual-bucket":
    case "region-mismatch":
      return <ConnectionScopedDialogContent dialog={dialog} props={props} />;
    case "download":
    case "upload":
      return <TransferDialogContent dialog={dialog} props={props} />;
    case "load-all":
    case "row-ceiling":
      return <LoadDialogContent dialog={dialog} props={props} />;
    case "confirm-delete":
    case "create-object":
    case "rename":
    case "tags":
    case "metadata":
    case "presign":
      return <ObjectDialogContent dialog={dialog} props={props} />;
  }
  return assertNever(dialog);
}

interface LoadDialogContentProps {
  dialog: LoadDialogState;
  props: LoadDialogActions;
}

export function LoadDialogContent({ dialog, props }: LoadDialogContentProps): ReactElement {
  switch (dialog.kind) {
    case "load-all":
      return (
        <LoadAllDialog
          estimateMessage={dialog.estimate.message}
          filterText={dialog.filterText}
          loadedCount={dialog.loadedCount}
          reason={dialog.reason}
          confirmLoadAll={props.confirmLoadAll}
        />
      );
    case "row-ceiling":
      return (
        <RowCeilingDialogAdapter
          dialog={dialog}
          setDialog={props.setDialog}
          confirmRowSoftCeiling={props.confirmRowSoftCeiling}
        />
      );
  }
  return assertNever(dialog);
}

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
