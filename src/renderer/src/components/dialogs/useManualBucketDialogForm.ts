import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import type { ManualBucketDialogState } from "../../state/dialogState.js";

export interface ManualBucketDialogFormValues {
  bucket: string;
}

interface ManualBucketSubmitMeta {
  openAfterSave: boolean;
}

interface UseManualBucketDialogFormOptions {
  dialog: ManualBucketDialogState;
  saveManualBucket(openAfterSave?: boolean): void | Promise<void>;
}

const DEFAULT_MANUAL_BUCKET_SUBMIT_META: ManualBucketSubmitMeta = {
  openAfterSave: true,
};

export function useManualBucketDialogForm({
  dialog,
  saveManualBucket,
}: UseManualBucketDialogFormOptions) {
  const form = useForm({
    defaultValues: manualBucketDialogFormValues(dialog),
    onSubmitMeta: DEFAULT_MANUAL_BUCKET_SUBMIT_META,
    onSubmit: async ({ meta }) => {
      await saveManualBucket(meta.openAfterSave);
    },
  });

  useEffect(() => {
    const nextBucket = manualBucketDialogFormValues(dialog).bucket;
    if (form.state.values.bucket !== nextBucket) {
      form.setFieldValue("bucket", nextBucket);
    }
  }, [dialog, form]);

  return form;
}

export type ManualBucketDialogFormApi = ReturnType<typeof useManualBucketDialogForm>;

export function manualBucketDialogFormValues(
  dialog: ManualBucketDialogState,
): ManualBucketDialogFormValues {
  return { bucket: dialog.bucket };
}
