import type { ReactElement } from "react";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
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
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Manual Bucket</h2>
      <p>Pin a bucket when bucket discovery is blocked or incomplete.</p>
      <FieldGroup>
        <ManualBucketDialogField form={form} onBucketChange={updateBucket} />
      </FieldGroup>
      <ManualBucketDialogActions form={form} />
    </form>
  );
}
