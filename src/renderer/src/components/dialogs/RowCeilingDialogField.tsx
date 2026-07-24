import type { ReactElement } from "react";
import { formatCount } from "../../../../shared/model.js";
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
    return `Enter a finite value of at least ${formatCount(dialog.loadedCount)}.`;
  }
  return `Enter a finite value greater than ${formatCount(dialog.ceiling)}.`;
}

export function RowCeilingDialogField({
  dialog,
  form,
  onNextCeilingChange,
}: RowCeilingDialogFieldProps): ReactElement {
  return (
    <form.Field name="nextCeiling">
      {(field) => {
        const isValid = isValidRowCeilingDialogFormValues(dialog, {
          nextCeiling: field.state.value,
        });

        return (
          <Field data-invalid={!isValid}>
            <FieldLabel htmlFor="row-soft-ceiling-input">New row ceiling</FieldLabel>
            <Input
              aria-describedby={!isValid ? ROW_CEILING_ERROR_ID : undefined}
              aria-invalid={!isValid}
              aria-label="New row soft ceiling"
              id="row-soft-ceiling-input"
              min={dialog.loadedCount}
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
