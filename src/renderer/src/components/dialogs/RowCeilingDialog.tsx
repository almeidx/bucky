import { useStore } from "@tanstack/react-form";
import type { ReactElement } from "react";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup } from "../ui/field.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { RowCeilingDialogActions } from "./RowCeilingDialogActions.js";
import { RowCeilingDialogField } from "./RowCeilingDialogField.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import {
  isValidRowCeilingDialogFormValues,
  useRowCeilingDialogForm,
} from "./useRowCeilingDialogForm.js";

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
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  return (
    <form
      aria-busy={isSubmitting}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting) {
          return;
        }
        if (!isValidRowCeilingDialogFormValues(dialog, form.state.values)) {
          event.currentTarget.querySelector<HTMLInputElement>("#row-soft-ceiling-input")?.focus();
          return;
        }
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle>Row Soft Ceiling</DialogTitle>
          <DialogDescription>
            {formatCount(dialog.loadedCount)} rows are loaded and more rows are available.
            Continuing may use substantial memory.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <FieldGroup>
          <RowCeilingDialogField
            dialog={dialog}
            form={form}
            onNextCeilingChange={onNextCeilingChange}
          />
        </FieldGroup>
      </DialogScrollableBody>
      <RowCeilingDialogActions dialog={dialog} form={form} onStop={onStop} />
    </form>
  );
}
