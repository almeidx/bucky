import type { ReactElement } from "react";
import { ConnectionScopedDialogContent } from "./ConnectionScopedDialogContent.js";
import type { ActiveDialogState, DialogRendererContentProps } from "./DialogRenderer.types.js";
import { LoadDialogContent } from "./LoadDialogContent.js";
import { ObjectDialogContent } from "./ObjectDialogContent.js";
import { TransferDialogContent } from "./TransferDialogContent.js";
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
