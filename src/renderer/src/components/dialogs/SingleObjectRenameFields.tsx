import type { ReactElement } from "react";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { FieldGroup } from "../ui/field.js";
import { SingleObjectRenameConflictPolicyField } from "./SingleObjectRenameConflictPolicyField.js";
import { SingleObjectRenameNameField } from "./SingleObjectRenameNameField.js";
import type { RenameDialogFormApi, RenameDialogFormFieldChange } from "./useRenameDialogForm.js";

interface SingleObjectRenameFieldsProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameFields({
  dialog,
  form,
  onFieldChange,
}: SingleObjectRenameFieldsProps): ReactElement {
  return (
    <FieldGroup>
      <SingleObjectRenameNameField dialog={dialog} form={form} onFieldChange={onFieldChange} />
      <SingleObjectRenameConflictPolicyField form={form} onFieldChange={onFieldChange} />
    </FieldGroup>
  );
}
