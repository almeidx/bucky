import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import { isDialogSubmitEvent } from "./renameDialogSubmit.js";
import {
  renameDialogWithFormValues,
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
} from "./useRenameDialogForm.js";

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
  if (!dialog.typedValue) {
    return null;
  }
  return (
    <>
      <Alert variant="destructive">
        <AlertDescription>
          Recursive prefix {dialog.operation === "copy" ? "copies" : "moves"} enumerate objects as
          the operation runs; the total is still being discovered. Type{" "}
          {dialog.typedTarget === "bucket" ? "the bucket name" : "the exact source prefix"} before
          starting.
        </AlertDescription>
      </Alert>
      <FieldGroup>
        <form.Field name="typed">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="batch-rename-typed-confirmation">
                Typed rename confirmation
              </FieldLabel>
              <Input
                aria-label="Typed rename confirmation"
                id="batch-rename-typed-confirmation"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const typed = event.currentTarget.value;
                  field.handleChange(typed);
                  onFieldChange("typed", typed);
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
            </Field>
          )}
        </form.Field>
      </FieldGroup>
    </>
  );
}
