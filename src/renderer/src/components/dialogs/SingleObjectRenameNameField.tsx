import type { ReactElement } from "react";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import { singleObjectRenameNameError } from "./singleObjectRenameState.js";
import {
  renameDialogWithFormValues,
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
} from "./useRenameDialogForm.js";

const SINGLE_OBJECT_RENAME_DESCRIPTION_ID = "single-object-rename-name-description";
const SINGLE_OBJECT_RENAME_ERROR_ID = "single-object-rename-name-error";

interface SingleObjectRenameNameFieldProps {
  disabled: boolean;
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameNameField({
  disabled,
  dialog,
  form,
  onFieldChange,
}: SingleObjectRenameNameFieldProps): ReactElement {
  return (
    <form.Field name="singleObjectName">
      {(field) => {
        const error = singleObjectRenameNameError(dialog, field.state.value);
        const invalid = error !== undefined;
        const unchanged =
          !invalid &&
          isRenameDisabled(
            renameDialogWithFormValues(dialog, {
              ...form.state.values,
              singleObjectName: field.state.value,
            }),
          );
        const describedBy = invalid
          ? SINGLE_OBJECT_RENAME_ERROR_ID
          : unchanged
            ? SINGLE_OBJECT_RENAME_DESCRIPTION_ID
            : undefined;
        return (
          <Field data-disabled={disabled} data-invalid={invalid}>
            <FieldLabel htmlFor="single-object-rename-name">New name</FieldLabel>
            <Input
              aria-describedby={describedBy}
              aria-invalid={invalid}
              disabled={disabled}
              id="single-object-rename-name"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const singleObjectName = event.currentTarget.value;
                field.handleChange(singleObjectName);
                onFieldChange("singleObjectName", singleObjectName);
              }}
            />
            {error ? (
              <FieldError id={SINGLE_OBJECT_RENAME_ERROR_ID}>{error}</FieldError>
            ) : unchanged ? (
              <FieldDescription id={SINGLE_OBJECT_RENAME_DESCRIPTION_ID}>
                Enter a different file name to make a change.
              </FieldDescription>
            ) : null}
          </Field>
        );
      }}
    </form.Field>
  );
}
