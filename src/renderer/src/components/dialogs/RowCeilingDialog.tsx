import { type ReactElement } from "react";
import { formatCount } from "../../../../shared/model.js";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { FieldGroup } from "../ui/field.js";
import { RowCeilingDialogActions } from "./RowCeilingDialogActions.js";
import { RowCeilingDialogField } from "./RowCeilingDialogField.js";
import { useRowCeilingDialogForm } from "./useRowCeilingDialogForm.js";

export function RowCeilingDialog({
  dialog,
  confirmRowCeiling,
  onNextCeilingChange,
  onStop,
}: {
  dialog: RowCeilingDialogState;
  confirmRowCeiling(): void | Promise<void>;
  onNextCeilingChange(nextCeiling: number): void;
  onStop(): void;
}): ReactElement {
  const form = useRowCeilingDialogForm({ confirmRowCeiling, dialog });

  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Row Soft Ceiling</h2>
      <p>
        {formatCount(dialog.loadedCount)} rows are loaded and more rows are available. Continuing
        may use substantial memory.
      </p>
      <FieldGroup>
        <RowCeilingDialogField
          dialog={dialog}
          form={form}
          onNextCeilingChange={onNextCeilingChange}
        />
      </FieldGroup>
      <RowCeilingDialogActions dialog={dialog} form={form} onStop={onStop} />
    </form>
  );
}
