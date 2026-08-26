import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import type { RemoteConflictPolicy } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogState.js";

export interface RenameDialogFormValues {
  destinationBucket: string;
  destinationPrefix: string;
  remoteConflictPolicy: RemoteConflictPolicy;
  singleObjectName: string;
  typed: string;
}

interface UseRenameDialogFormOptions {
  confirmRename(attempt: RenameDialogState): void | Promise<void>;
  dialog: RenameDialogState;
}

export function useRenameDialogForm({ confirmRename, dialog }: UseRenameDialogFormOptions) {
  const form = useForm({
    defaultValues: renameDialogFormValues(dialog),
    onSubmit: async ({ value }) => {
      await confirmRename(renameDialogWithFormValues(dialog, value));
    },
  });

  useEffect(() => {
    const nextValues = renameDialogFormValues(dialog);
    if (form.state.values.destinationBucket !== nextValues.destinationBucket) {
      form.setFieldValue("destinationBucket", nextValues.destinationBucket);
    }
    if (form.state.values.destinationPrefix !== nextValues.destinationPrefix) {
      form.setFieldValue("destinationPrefix", nextValues.destinationPrefix);
    }
    if (form.state.values.remoteConflictPolicy !== nextValues.remoteConflictPolicy) {
      form.setFieldValue("remoteConflictPolicy", nextValues.remoteConflictPolicy);
    }
    if (form.state.values.singleObjectName !== nextValues.singleObjectName) {
      form.setFieldValue("singleObjectName", nextValues.singleObjectName);
    }
    if (form.state.values.typed !== nextValues.typed) {
      form.setFieldValue("typed", nextValues.typed);
    }
  }, [dialog, form]);

  return form;
}

export type RenameDialogFormApi = ReturnType<typeof useRenameDialogForm>;
export type RenameDialogFormField = keyof RenameDialogFormValues;
export type RenameDialogFormFieldChange = <K extends RenameDialogFormField>(
  field: K,
  value: RenameDialogFormValues[K],
) => void;

export function renameDialogFormValues(dialog: RenameDialogState): RenameDialogFormValues {
  return {
    destinationBucket: dialog.destinationBucket,
    destinationPrefix: dialog.destinationPrefix,
    remoteConflictPolicy: dialog.remoteConflictPolicy,
    singleObjectName: dialog.singleObjectName ?? "",
    typed: dialog.typed,
  };
}

export function renameDialogWithFormValues(
  dialog: RenameDialogState,
  values: RenameDialogFormValues,
): RenameDialogState {
  return {
    ...dialog,
    destinationBucket: values.destinationBucket,
    destinationPrefix: values.destinationPrefix,
    remoteConflictPolicy: values.remoteConflictPolicy,
    singleObjectName: dialog.singleObjectName === undefined ? undefined : values.singleObjectName,
    typed: values.typed,
  };
}
