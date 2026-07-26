import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { BatchRenameDestinationControls } from "./BatchRenameDestinationControls.js";
import { BatchRenameRiskNotice } from "./BatchRenameRiskNotice.js";
import { BatchRenameTypedConfirmation } from "./BatchRenameTypedConfirmation.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import {
  renameDialogWithFormValues,
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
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
      <DialogHeader>
        <DialogTitle>{dialog.operation === "copy" ? "Copy" : "Rename / Move"}</DialogTitle>
      </DialogHeader>
      <DialogScrollableBody>
        <BatchRenameDestinationControls form={form} onFieldChange={onFieldChange} />
        <BatchRenameRiskNotice dialog={dialog} />
        <BatchRenameTypedConfirmation dialog={dialog} form={form} onFieldChange={onFieldChange} />
      </DialogScrollableBody>
      <DialogFooter>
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
      </DialogFooter>
    </form>
  );
}
