import { Check, MapPin, X } from "lucide-react";
import { useEffect, useRef, type ReactElement } from "react";
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "#components/ui/alert-dialog";
import { Spinner } from "#components/ui/spinner";
import type { ConnectionScopedDialogState } from "../../state/dialogState.js";
import { ConfirmDeleteBucketDialog } from "./ConfirmDeleteBucketDialog.js";
import { ConfirmRemoveConnectionDialog } from "./ConfirmRemoveConnectionDialog.js";
import { ConnectionDialogContent } from "./ConnectionDialogContent.js";
import { DialogErrorAlert } from "./DialogErrorAlert.js";
import type { ConnectionDialogContentProps as ConnectionDialogActions } from "./DialogRenderer.types.js";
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
          error={dialog.error}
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
  error,
  confirmRegionAdoption,
}: {
  bucket: string;
  correctRegion: string;
  currentRegion?: string;
  error?: string;
  confirmRegionAdoption(): void | Promise<void>;
}): ReactElement {
  const { pending, run } = usePendingDialogAction(confirmRegionAdoption);
  const actionRef = useRef<HTMLButtonElement>(null);
  const wasPendingRef = useRef(false);
  const retry = Boolean(error);

  useEffect(() => {
    if (wasPendingRef.current && !pending) {
      actionRef.current?.focus();
    }
    wasPendingRef.current = pending;
  }, [pending]);

  return (
    <div aria-busy={pending} className="contents">
      <AlertDialogHeader>
        <AlertDialogMedia>
          <MapPin aria-hidden="true" />
        </AlertDialogMedia>
        <AlertDialogTitle>Use Detected Region?</AlertDialogTitle>
        <AlertDialogDescription className="min-w-0 break-words">
          <span className="flex min-w-0 flex-col gap-1">
            <span>
              Bucket: <span className="break-all">{bucket}</span>
            </span>
            <span>
              Configured region:{" "}
              <span className="break-all">{currentRegion ?? "connection default"}</span>
            </span>
            <span>
              Detected region: <span className="break-all">{correctRegion}</span>
            </span>
            <span>Save it for this bucket and retry the request?</span>
          </span>
        </AlertDialogDescription>
      </AlertDialogHeader>
      <DialogErrorAlert message={error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending} type="button">
          <X data-icon="inline-start" />
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction
          ref={actionRef}
          disabled={pending}
          onClick={() => void run()}
          type="button"
        >
          {pending ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Check data-icon="inline-start" />
          )}
          {pending ? "Saving and Retrying" : retry ? "Try Again" : "Save and Retry"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </div>
  );
}
