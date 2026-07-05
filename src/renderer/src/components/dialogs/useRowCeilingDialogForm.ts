import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { isValidRowSoftCeiling } from "./rowSoftCeilingState.js";

export interface RowCeilingDialogFormValues {
  nextCeiling: number;
}

interface UseRowCeilingDialogFormOptions {
  confirmRowCeiling(): void | Promise<void>;
  dialog: RowCeilingDialogState;
}

export function useRowCeilingDialogForm({
  confirmRowCeiling,
  dialog,
}: UseRowCeilingDialogFormOptions) {
  const form = useForm({
    defaultValues: rowCeilingDialogFormValues(dialog),
    onSubmit: async () => {
      await confirmRowCeiling();
    },
  });

  useEffect(() => {
    const nextCeiling = rowCeilingDialogFormValues(dialog).nextCeiling;
    if (form.state.values.nextCeiling !== nextCeiling) {
      form.setFieldValue("nextCeiling", nextCeiling);
    }
  }, [dialog, form]);

  return form;
}

export type RowCeilingDialogFormApi = ReturnType<typeof useRowCeilingDialogForm>;

export function rowCeilingDialogFormValues(
  dialog: RowCeilingDialogState,
): RowCeilingDialogFormValues {
  return { nextCeiling: dialog.nextCeiling };
}

export function rowCeilingDialogWithFormValues(
  dialog: RowCeilingDialogState,
  values: RowCeilingDialogFormValues,
): RowCeilingDialogState {
  return { ...dialog, nextCeiling: values.nextCeiling };
}

export function isValidRowCeilingDialogFormValues(
  dialog: RowCeilingDialogState,
  values: RowCeilingDialogFormValues,
): boolean {
  return isValidRowSoftCeiling(rowCeilingDialogWithFormValues(dialog, values));
}
