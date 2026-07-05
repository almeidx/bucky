import type { ReactElement } from "react";
import type { LoadDialogState } from "../../state/dialogState.js";
import type { LoadDialogContentProps as LoadDialogActions } from "./DialogRenderer.types.js";
import { RowCeilingDialogAdapter } from "./DialogContentAdapters.js";
import { LoadAllDialog } from "./LoadAllDialog.js";
import { assertNever } from "./dialogContentExhaustive.js";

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
