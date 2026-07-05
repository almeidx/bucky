import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { AppButton } from "../ui/AppButton.js";
import { BatchRenameDestinationControls } from "./BatchRenameDestinationControls.js";
import { BatchRenameRiskNotice } from "./BatchRenameRiskNotice.js";
import { BatchRenameTypedConfirmation } from "./BatchRenameTypedConfirmation.js";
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
  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>{dialog.operation === "copy" ? "Copy" : "Rename / Move"}</h2>
      <BatchRenameDestinationControls form={form} onFieldChange={onFieldChange} />
      <BatchRenameRiskNotice dialog={dialog} />
      <BatchRenameTypedConfirmation dialog={dialog} form={form} onFieldChange={onFieldChange} />
      <form.Subscribe selector={(state) => state.values}>
        {(values) => (
          <AppButton
            aria-label={dialog.operation === "copy" ? "Start copy" : "Start rename or move"}
            disabled={isRenameDisabled(renameDialogWithFormValues(dialog, values))}
            type="submit"
          >
            <Check />
            Start
          </AppButton>
        )}
      </form.Subscribe>
    </form>
  );
}
