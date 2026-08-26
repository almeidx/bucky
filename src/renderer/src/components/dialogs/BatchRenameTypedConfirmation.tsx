import { useStore } from "@tanstack/react-form";
import type { ReactElement } from "react";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import {
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
} from "./useRenameDialogForm.js";
import { typedConfirmationErrorMessage } from "./typedConfirmationValidation.js";

const TYPED_RENAME_CONFIRMATION_ERROR_ID = "batch-rename-typed-confirmation-error";
const TYPED_RENAME_CONFIRMATION_DESCRIPTION_ID = "batch-rename-typed-confirmation-description";

interface BatchRenameTypedConfirmationProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function BatchRenameTypedConfirmation({
  dialog,
  form,
  onFieldChange,
}: BatchRenameTypedConfirmationProps): ReactElement | null {
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  if (!dialog.typedValue) {
    return null;
  }
  return (
    <FieldGroup>
      <form.Field name="typed">
        {(field) => {
          const errorMessage = typedConfirmationErrorMessage(field.state.value, dialog.typedValue);
          const invalid = Boolean(errorMessage);
          return (
            <Field data-disabled={isSubmitting} data-invalid={invalid}>
              <FieldLabel htmlFor="batch-rename-typed-confirmation">Confirmation</FieldLabel>
              <Input
                aria-describedby={`${TYPED_RENAME_CONFIRMATION_DESCRIPTION_ID}${invalid ? ` ${TYPED_RENAME_CONFIRMATION_ERROR_ID}` : ""}`}
                aria-invalid={invalid}
                aria-label="Confirmation"
                disabled={isSubmitting}
                id="batch-rename-typed-confirmation"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const typed = event.currentTarget.value;
                  field.handleChange(typed);
                  onFieldChange("typed", typed);
                }}
                required
              />
              <FieldDescription id={TYPED_RENAME_CONFIRMATION_DESCRIPTION_ID}>
                Recursive {dialog.operation === "copy" ? "copy" : "move"} discovers objects while it
                runs. Confirmation is required before queueing it.
              </FieldDescription>
              {errorMessage && (
                <FieldError id={TYPED_RENAME_CONFIRMATION_ERROR_ID}>{errorMessage}</FieldError>
              )}
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}
