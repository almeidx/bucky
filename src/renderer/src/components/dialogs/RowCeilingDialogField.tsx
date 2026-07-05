import type { ReactElement } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Input } from "../ui/input.js";
import type { RowCeilingDialogFormApi } from "./useRowCeilingDialogForm.js";

interface RowCeilingDialogFieldProps {
  dialog: RowCeilingDialogState;
  form: RowCeilingDialogFormApi;
  onNextCeilingChange(nextCeiling: number): void;
}

export function RowCeilingDialogField({
  dialog,
  form,
  onNextCeilingChange,
}: RowCeilingDialogFieldProps): ReactElement {
  return (
    <form.Field name="nextCeiling">
      {(field) => (
        <label htmlFor="row-soft-ceiling-input">
          New row ceiling
          <Input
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
        </label>
      )}
    </form.Field>
  );
}
