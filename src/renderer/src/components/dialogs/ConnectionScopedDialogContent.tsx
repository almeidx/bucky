import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { type ConnectionScopedDialogState } from "../../state/dialogState.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Spinner } from "../ui/spinner.js";
import { ConfirmDeleteBucketDialog } from "./ConfirmDeleteBucketDialog.js";
import { ConfirmRemoveConnectionDialog } from "./ConfirmRemoveConnectionDialog.js";
import { ConnectionDialogContent } from "./ConnectionDialogContent.js";
import { type ConnectionDialogContentProps as ConnectionDialogActions } from "./DialogRenderer.types.js";
import { ManualBucketDialog } from "./ManualBucketDialog.js";
import { assertNever } from "./dialogContentExhaustive.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";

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

export function RegionMismatchDialog({
  bucket,
  correctRegion,
  currentRegion,
  confirmRegionAdoption,
}: {
  bucket: string;
  correctRegion: string;
  currentRegion?: string;
  confirmRegionAdoption(): void | Promise<void>;
}): ReactElement {
  const { pending, run } = usePendingDialogAction(confirmRegionAdoption);

  return (
    <div aria-busy={pending} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Bucket Region</DialogTitle>
        <DialogDescription>
          {bucket} is configured for {currentRegion ?? "the current region"}, but the provider
          reports {correctRegion}. Use and remember that region for this bucket?
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          aria-label={pending ? "Applying detected bucket region" : "Use detected bucket region"}
          disabled={pending}
          onClick={() => void run()}
          type="button"
        >
          {pending ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
          {pending ? "Applying" : `Use ${correctRegion}`}
        </Button>
      </DialogFooter>
    </div>
  );
}
