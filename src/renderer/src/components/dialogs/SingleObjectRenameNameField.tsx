import type { ReactElement } from "react";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { isDialogSubmitEvent } from "./renameDialogSubmit.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import {
  renameDialogWithFormValues,
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
} from "./useRenameDialogForm.js";

const SINGLE_OBJECT_RENAME_DESCRIPTION_ID = "single-object-rename-name-description";
const SINGLE_OBJECT_RENAME_ERROR_ID = "single-object-rename-name-error";

interface SingleObjectRenameNameFieldProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameNameField({
  dialog,
  form,
  onFieldChange,
}: SingleObjectRenameNameFieldProps): ReactElement {
  return (
    <form.Field name="singleObjectName">
      {(field) => {
        const required = field.state.value.length === 0;
        const unchanged =
          !required &&
          isRenameDisabled(
            renameDialogWithFormValues(dialog, {
              ...form.state.values,
              singleObjectName: field.state.value,
            }),
          );
        const describedBy = required
          ? SINGLE_OBJECT_RENAME_ERROR_ID
          : unchanged
            ? SINGLE_OBJECT_RENAME_DESCRIPTION_ID
            : undefined;
        return (
          <Field data-invalid={required}>
            <FieldLabel htmlFor="single-object-rename-name">New name</FieldLabel>
            <Input
              aria-describedby={describedBy}
              aria-invalid={required}
              aria-label="New file name"
              id="single-object-rename-name"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const singleObjectName = event.currentTarget.value;
                field.handleChange(singleObjectName);
                onFieldChange("singleObjectName", singleObjectName);
              }}
              onKeyDown={(event) => {
                if (
                  isDialogSubmitEvent(event) &&
                  !form.state.isSubmitting &&
                  !isRenameDisabled(renameDialogWithFormValues(dialog, form.state.values))
                ) {
                  event.preventDefault();
                  void form.handleSubmit();
                }
              }}
            />
            {required ? (
              <FieldError id={SINGLE_OBJECT_RENAME_ERROR_ID}>Enter a file name.</FieldError>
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
