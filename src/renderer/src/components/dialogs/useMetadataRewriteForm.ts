import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import type { MetadataDialogState } from "../../state/dialogStore.js";

export interface MetadataRewriteFormValues {
  cacheControl: string;
  contentDisposition: string;
  contentEncoding: string;
  contentType: string;
  userMetadata: string;
}

interface UseMetadataRewriteFormOptions {
  confirmMetadata(): void | Promise<void>;
  dialog: MetadataDialogState;
}

export function useMetadataRewriteForm({ confirmMetadata, dialog }: UseMetadataRewriteFormOptions) {
  const form = useForm({
    defaultValues: metadataRewriteFormValues(dialog),
    onSubmit: async () => {
      await confirmMetadata();
    },
  });

  useEffect(() => {
    const nextValues = metadataRewriteFormValues(dialog);
    if (form.state.values.cacheControl !== nextValues.cacheControl) {
      form.setFieldValue("cacheControl", nextValues.cacheControl);
    }
    if (form.state.values.contentDisposition !== nextValues.contentDisposition) {
      form.setFieldValue("contentDisposition", nextValues.contentDisposition);
    }
    if (form.state.values.contentEncoding !== nextValues.contentEncoding) {
      form.setFieldValue("contentEncoding", nextValues.contentEncoding);
    }
    if (form.state.values.contentType !== nextValues.contentType) {
      form.setFieldValue("contentType", nextValues.contentType);
    }
    if (form.state.values.userMetadata !== nextValues.userMetadata) {
      form.setFieldValue("userMetadata", nextValues.userMetadata);
    }
  }, [dialog, form]);

  return form;
}

export type MetadataRewriteFormApi = ReturnType<typeof useMetadataRewriteForm>;

export function metadataRewriteFormValues(dialog: MetadataDialogState): MetadataRewriteFormValues {
  return {
    cacheControl: dialog.cacheControl,
    contentDisposition: dialog.contentDisposition,
    contentEncoding: dialog.contentEncoding,
    contentType: dialog.contentType,
    userMetadata: dialog.userMetadata,
  };
}

export function metadataDialogWithFormValues(
  dialog: MetadataDialogState,
  values: MetadataRewriteFormValues,
): MetadataDialogState {
  return {
    ...dialog,
    cacheControl: values.cacheControl,
    contentDisposition: values.contentDisposition,
    contentEncoding: values.contentEncoding,
    contentType: values.contentType,
    userMetadata: values.userMetadata,
  };
}
