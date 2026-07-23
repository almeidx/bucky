import type { ReactElement } from "react";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup } from "../ui/field.js";
import { ManualBucketDialogActions } from "./ManualBucketDialogActions.js";
import { ManualBucketDialogField } from "./ManualBucketDialogField.js";
import { useManualBucketDialogForm } from "./useManualBucketDialogForm.js";

interface ManualBucketDialogProps {
  dialog: Extract<DialogState, { kind: "manual-bucket" }>;
  setDialog(value: DialogStateUpdater): void;
  saveManualBucket(openAfterSave?: boolean): Promise<void>;
}

export function ManualBucketDialog({
  dialog,
  setDialog,
  saveManualBucket,
}: ManualBucketDialogProps): ReactElement {
  const form = useManualBucketDialogForm({ dialog, saveManualBucket });

  function updateBucket(bucket: string): void {
    setDialog((current) =>
      current.kind === "manual-bucket" &&
      current.source.tabId === dialog.source.tabId &&
      current.source.connectionId === dialog.source.connectionId
        ? { ...current, bucket }
        : current,
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Manual Bucket</DialogTitle>
        <DialogDescription>
          Pin a bucket when bucket discovery is blocked or incomplete.
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <ManualBucketDialogField form={form} onBucketChange={updateBucket} />
      </FieldGroup>
      <ManualBucketDialogActions form={form} />
    </form>
  );
}
