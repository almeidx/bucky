import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { ObjectRow } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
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
  return (
    <form
      className="dialog-stack rename-file-dialog"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Rename File</h2>
      <SingleObjectRenameSummary dialog={dialog} singleObject={singleObject} />
      <SingleObjectRenameFields dialog={dialog} form={form} onFieldChange={onFieldChange} />
      <SingleObjectRenameOverwriteWarning dialog={dialog} singleObject={singleObject} />
      <form.Subscribe selector={(state) => state.values}>
        {(values) => (
          <Button
            aria-label="Rename file"
            disabled={isRenameDisabled(renameDialogWithFormValues(dialog, values))}
            type="submit"
            variant="outline"
          >
            <Check data-icon="inline-start" />
            Rename
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
