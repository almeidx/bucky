import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { ObjectRow } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import { SingleObjectRenameFields } from "./SingleObjectRenameFields.js";
import { SingleObjectRenameOverwriteWarning } from "./SingleObjectRenameOverwriteWarning.js";
import { SingleObjectRenameSummary } from "./SingleObjectRenameSummary.js";
import {
  renameDialogWithFormValues,
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
} from "./useRenameDialogForm.js";

interface SingleObjectRenameDialogProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
  singleObject: ObjectRow;
}

export function SingleObjectRenameDialog({
  dialog,
  form,
  onFieldChange,
  singleObject,
}: SingleObjectRenameDialogProps): ReactElement {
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
        <DialogTitle>Rename File</DialogTitle>
      </DialogHeader>
      <DialogScrollableBody>
        <SingleObjectRenameSummary dialog={dialog} singleObject={singleObject} />
        <SingleObjectRenameFields dialog={dialog} form={form} onFieldChange={onFieldChange} />
        <SingleObjectRenameOverwriteWarning dialog={dialog} singleObject={singleObject} />
      </DialogScrollableBody>
      <DialogFooter>
        <form.Subscribe
          selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
        >
          {([values, canSubmit, isSubmitting]) => (
            <Button
              aria-label={isSubmitting ? "Renaming file" : "Rename file"}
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
              {isSubmitting ? "Renaming" : "Rename"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
