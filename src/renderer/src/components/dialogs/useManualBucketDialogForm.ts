import { useForm } from "@tanstack/react-form";
import { useEffect, useState } from "react";
import type { ManualBucketDialogState } from "../../state/dialogState.js";

export interface ManualBucketDialogFormValues {
  bucket: string;
}

interface ManualBucketSubmitMeta {
  openAfterSave: boolean;
}

export type ManualBucketSubmitIntent = "save" | "save-and-open";

interface UseManualBucketDialogFormOptions {
  dialog: ManualBucketDialogState;
  onSubmitStart?(): void;
  saveManualBucket(openAfterSave?: boolean): void | Promise<void>;
}

const DEFAULT_MANUAL_BUCKET_SUBMIT_META: ManualBucketSubmitMeta = {
  openAfterSave: true,
};

export function useManualBucketDialogForm({
  dialog,
  onSubmitStart,
  saveManualBucket,
}: UseManualBucketDialogFormOptions) {
  const [submitIntent, setSubmitIntent] = useState<ManualBucketSubmitIntent>();
  const form = useForm({
    defaultValues: manualBucketDialogFormValues(dialog),
    onSubmitMeta: DEFAULT_MANUAL_BUCKET_SUBMIT_META,
    onSubmit: async ({ meta }) => {
      setSubmitIntent(meta.openAfterSave ? "save-and-open" : "save");
      onSubmitStart?.();
      try {
        await saveManualBucket(meta.openAfterSave);
      } finally {
        setSubmitIntent(undefined);
      }
    },
  });

  useEffect(() => {
    const nextBucket = manualBucketDialogFormValues(dialog).bucket;
    if (form.state.values.bucket !== nextBucket) {
      form.setFieldValue("bucket", nextBucket);
    }
  }, [dialog, form]);

  return { form, submitIntent };
}

export type ManualBucketDialogFormApi = ReturnType<typeof useManualBucketDialogForm>["form"];

export function manualBucketDialogFormValues(
  dialog: ManualBucketDialogState,
): ManualBucketDialogFormValues {
  return { bucket: dialog.bucket };
}
