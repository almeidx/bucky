import type { ReactElement } from "react";
import type { RemoteConflictPolicy } from "../../../../shared/types.js";
import { Field, FieldLabel } from "../ui/field.js";
import { NativeSelect } from "../ui/native-select.js";
import type { RenameDialogFormApi, RenameDialogFormFieldChange } from "./useRenameDialogForm.js";

interface SingleObjectRenameConflictPolicyFieldProps {
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameConflictPolicyField({
  form,
  onFieldChange,
}: SingleObjectRenameConflictPolicyFieldProps): ReactElement {
  return (
    <form.Field name="remoteConflictPolicy">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="single-object-rename-conflict-policy">
            Remote conflict policy
          </FieldLabel>
          <NativeSelect
            aria-label="Remote conflict policy"
            id="single-object-rename-conflict-policy"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const remoteConflictPolicy = event.currentTarget.value as RemoteConflictPolicy;
              field.handleChange(remoteConflictPolicy);
              onFieldChange("remoteConflictPolicy", remoteConflictPolicy);
            }}
          >
            <option value="cancel">Cancel if the name exists</option>
            <option value="skip">Skip if the name exists</option>
            <option value="overwrite">Overwrite existing object</option>
          </NativeSelect>
        </Field>
      )}
    </form.Field>
  );
}
