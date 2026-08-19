import type { ReactElement } from "react";
import type { ConnectionScopedDialogState } from "../../state/dialogState.js";
import { ConfirmDeleteBucketDialog } from "./ConfirmDeleteBucketDialog.js";
import { ConfirmRemoveConnectionDialog } from "./ConfirmRemoveConnectionDialog.js";
import { ConnectionDialogContent } from "./ConnectionDialogContent.js";
import type { ConnectionDialogContentProps as ConnectionDialogActions } from "./DialogRenderer.types.js";
import { ManualBucketDialog } from "./ManualBucketDialog.js";
import { RegionMismatchDialog } from "./RegionMismatchDialog.js";
import { assertNever } from "./dialogContentExhaustive.js";

interface ConnectionScopedDialogContentProps {
  dialog: ConnectionScopedDialogState;
  props: ConnectionDialogActions;
}

export function ConnectionScopedDialogContent({
  dialog,
  props,
}: ConnectionScopedDialogContentProps): ReactElement {
  const { setDialog } = props;
  switch (dialog.kind) {
    case "connection":
      return <ConnectionDialogContent dialog={dialog} props={props} />;
    case "confirm-remove-connection":
      return (
        <ConfirmRemoveConnectionDialog
          dialog={dialog}
          confirmRemoveConnection={props.confirmRemoveConnection}
        />
      );
    case "confirm-delete-bucket":
      return (
        <ConfirmDeleteBucketDialog
          dialog={dialog}
          setDialog={setDialog}
          confirmDeleteBucket={props.confirmDeleteBucket}
        />
      );
    case "manual-bucket":
      return (
        <ManualBucketDialog
          dialog={dialog}
          setDialog={setDialog}
          saveManualBucket={props.saveManualBucket}
        />
      );
    case "region-mismatch":
      return (
        <RegionMismatchDialog
          bucket={dialog.bucket}
          correctRegion={dialog.correctRegion}
          currentRegion={dialog.currentRegion}
          confirmRegionAdoption={props.confirmRegionAdoption}
        />
      );
  }
  return assertNever(dialog);
}
