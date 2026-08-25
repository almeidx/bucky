import { useStore } from "@tanstack/react-form";
import type { ReactElement } from "react";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Field, FieldError, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import {
  isValidRowCeilingDialogFormValues,
  type RowCeilingDialogFormApi,
} from "./useRowCeilingDialogForm.js";

interface RowCeilingDialogFieldProps {
  dialog: RowCeilingDialogState;
  form: RowCeilingDialogFormApi;
  onNextCeilingChange(nextCeiling: number): void;
}

const ROW_CEILING_ERROR_ID = "row-soft-ceiling-error";

function rowCeilingErrorMessage(dialog: RowCeilingDialogState): string {
  if (dialog.loadedCount > dialog.ceiling) {
    return `Enter a number of at least ${formatCount(dialog.loadedCount)}.`;
  }
  return `Enter a number greater than ${formatCount(dialog.ceiling)}.`;
}

export function RowCeilingDialogField({
  dialog,
  form,
  onNextCeilingChange,
}: RowCeilingDialogFieldProps): ReactElement {
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  return (
    <form.Field name="nextCeiling">
      {(field) => {
        const isValid = isValidRowCeilingDialogFormValues(dialog, {
          nextCeiling: field.state.value,
        });

        return (
          <Field data-disabled={isSubmitting} data-invalid={!isValid}>
            <FieldLabel htmlFor="row-soft-ceiling-input">Maximum rows to load</FieldLabel>
            <Input
              aria-describedby={!isValid ? ROW_CEILING_ERROR_ID : undefined}
              aria-invalid={!isValid}
              disabled={isSubmitting}
              id="row-soft-ceiling-input"
              min={Math.max(dialog.loadedCount, dialog.ceiling + 1)}
              name={field.name}
              type="number"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const nextCeiling = Number(event.currentTarget.value);
                field.handleChange(nextCeiling);
                onNextCeilingChange(nextCeiling);
              }}
            />
            {!isValid && (
              <FieldError id={ROW_CEILING_ERROR_ID}>{rowCeilingErrorMessage(dialog)}</FieldError>
            )}
          </Field>
        );
      }}
    </form.Field>
  );
}
