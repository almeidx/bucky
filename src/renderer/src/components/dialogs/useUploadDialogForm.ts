import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import type { UploadRequest } from "../../../../shared/types.js";

export interface UploadDialogFormValues {
  conflictPolicy: UploadRequest["conflictPolicy"];
}

interface UseUploadDialogFormOptions {
  conflictPolicy: UploadRequest["conflictPolicy"];
  confirmUpload(): void | Promise<void>;
}

export function useUploadDialogForm({ conflictPolicy, confirmUpload }: UseUploadDialogFormOptions) {
  const form = useForm({
    defaultValues: uploadDialogFormValues(conflictPolicy),
    onSubmit: async () => {
      await confirmUpload();
    },
  });

  useEffect(() => {
    if (form.state.values.conflictPolicy !== conflictPolicy) {
      form.setFieldValue("conflictPolicy", conflictPolicy);
    }
  }, [conflictPolicy, form]);

  return form;
}

export function uploadDialogFormValues(
  conflictPolicy: UploadRequest["conflictPolicy"],
): UploadDialogFormValues {
  return { conflictPolicy };
}
