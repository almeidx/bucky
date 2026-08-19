import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { type RenameDialogState } from "../../state/dialogStore.js";
import { PreviewItemList } from "../PreviewItemList.js";
import { Alert, AlertDescription } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Spinner } from "../ui/spinner.js";
import { BatchRenameDestinationControls } from "./BatchRenameDestinationControls.js";
import { BatchRenameTypedConfirmation } from "./BatchRenameTypedConfirmation.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { renameOverwriteExamples } from "./renameDialogPreviewState.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import {
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
  renameDialogWithFormValues,
} from "./useRenameDialogForm.js";

interface BatchRenameDialogProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function BatchRenameDialog({
  dialog,
  form,
  onFieldChange,
}: BatchRenameDialogProps): ReactElement {
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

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
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle>{dialog.operation === "copy" ? "Copy" : "Rename / Move"}</DialogTitle>
          <DialogDescription className="sr-only">
            {dialog.operation === "copy" ? "Copy" : "Move"} the selected objects and review conflict
            handling before starting.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <BatchRenameDestinationControls form={form} onFieldChange={onFieldChange} />
        <BatchRenameRiskNotice dialog={dialog} />
        <BatchRenameTypedConfirmation dialog={dialog} form={form} onFieldChange={onFieldChange} />
      </DialogScrollableBody>
      <DialogFormFooter>
        <DialogFormCancelButton disabled={isSubmitting} />
        <form.Subscribe
          selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
        >
          {([values, canSubmit, isSubmitting]) => (
            <Button
              aria-label={
                isSubmitting
                  ? dialog.operation === "copy"
                    ? "Starting copy"
                    : "Starting rename or move"
                  : dialog.operation === "copy"
                    ? "Start copy"
                    : "Start rename or move"
              }
              disabled={
                !canSubmit ||
                isSubmitting ||
                isRenameDisabled(renameDialogWithFormValues(dialog, values))
              }
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" />
              )}
              {isSubmitting ? "Starting" : "Start"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFormFooter>
    </form>
  );
}

interface BatchRenameRiskNoticeProps {
  dialog: RenameDialogState;
}

export function BatchRenameRiskNotice({ dialog }: BatchRenameRiskNoticeProps): ReactElement {
  return (
    <>
      <Alert>
        <AlertDescription>
          {dialog.operation === "copy"
            ? "S3 copy leaves originals in place. Partial failure may copy only some destination objects."
            : "S3 move is copy followed by delete. Originals are deleted only after each copy succeeds. The operation is not atomic, so partial failure may leave data in both locations."}
        </AlertDescription>
      </Alert>
      {dialog.remoteConflictPolicy === "overwrite" && (
        <Alert variant="destructive">
          <AlertDescription>
            Overwrite policy may replace existing destination objects in{" "}
            {dialog.destinationBucket || "the current bucket"}.
            <PreviewItemList
              aria-label="Objects that may be overwritten"
              items={renameOverwriteExamples(
                dialog.rows,
                dialog.destinationPrefix,
                dialog.source.prefix,
              )}
            />
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
