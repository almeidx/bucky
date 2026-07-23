import { type ReactElement } from "react";
import { formatCount } from "../../../../shared/model.js";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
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
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Row Soft Ceiling</DialogTitle>
        <DialogDescription>
          {formatCount(dialog.loadedCount)} rows are loaded and more rows are available. Continuing
          may use substantial memory.
        </DialogDescription>
      </DialogHeader>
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
