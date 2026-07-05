import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";

export interface TagDialogFormValues {
  tags: string;
}

interface UseTagDialogFormOptions {
  confirmTags(): void | Promise<void>;
  tags: string;
}

export function useTagDialogForm({ confirmTags, tags }: UseTagDialogFormOptions) {
  const form = useForm({
    defaultValues: tagDialogFormValues(tags),
    onSubmit: async () => {
      await confirmTags();
    },
  });

  useEffect(() => {
    if (form.state.values.tags !== tags) {
      form.setFieldValue("tags", tags);
    }
  }, [form, tags]);

  return form;
}

export function tagDialogFormValues(tags: string): TagDialogFormValues {
  return { tags };
}
