import { useStore } from "@tanstack/react-form";
import type { ReactElement } from "react";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup } from "../ui/field.js";
import { normalizeManualBucketName } from "./dialogHelpers.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { ManualBucketDialogActions } from "./ManualBucketDialogActions.js";
import { ManualBucketDialogField } from "./ManualBucketDialogField.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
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
  const { form, submitIntent } = useManualBucketDialogForm({
    dialog,
    saveManualBucket,
    onSubmitStart: clearError,
  });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  function clearError(): void {
    setDialog((current) =>
      current.kind === "manual-bucket" &&
      current.source.tabId === dialog.source.tabId &&
      current.source.connectionId === dialog.source.connectionId
        ? { ...current, error: undefined }
        : current,
    );
  }

  function updateBucket(bucket: string): void {
    setDialog((current) =>
      current.kind === "manual-bucket" &&
      current.source.tabId === dialog.source.tabId &&
      current.source.connectionId === dialog.source.connectionId
        ? { ...current, bucket, error: undefined }
        : current,
    );
  }

  return (
    <form
      aria-busy={isSubmitting}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting) {
          return;
        }
        if (!normalizeManualBucketName(form.state.values.bucket)) {
          form.setFieldMeta("bucket", (meta) => ({ ...meta, isTouched: true }));
          event.currentTarget.querySelector<HTMLInputElement>("#manual-bucket-name")?.focus();
          return;
        }
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle>Manual Bucket</DialogTitle>
          <DialogDescription>
            Pin a bucket when bucket discovery is blocked or incomplete.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <FieldGroup>
          <ManualBucketDialogField
            disabled={isSubmitting}
            form={form}
            onBucketChange={updateBucket}
          />
        </FieldGroup>
      </DialogScrollableBody>
      <ManualBucketDialogActions form={form} submitIntent={submitIntent} />
    </form>
  );
}
