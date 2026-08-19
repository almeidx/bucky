import { useForm, useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { type ReactElement, useEffect } from "react";
import { type DialogStateUpdater } from "../../state/dialogStore.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Spinner } from "../ui/spinner.js";
import { Textarea } from "../ui/textarea.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { type ActiveDialogState } from "./DialogRenderer.types.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { tagDialogWarnings } from "./tagDialogState.js";

const TAGS_ERROR_ID = "object-tags-error";

interface TagsDialogProps {
  dialog: Extract<ActiveDialogState, { kind: "tags" }>;
  setDialog(value: DialogStateUpdater): void;
  confirmTags(): Promise<void>;
}

export function TagsDialog({ dialog, setDialog, confirmTags }: TagsDialogProps): ReactElement {
  const form = useTagDialogForm({ confirmTags, tags: dialog.tags });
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
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle>Tags</DialogTitle>
          <DialogDescription>
            Tags are written in place with S3 object tagging. This does not rewrite the object or
            change the ETag.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <form.Field name="tags">
        {(field) => {
          const warnings = tagDialogWarnings(field.state.value);
          const blocked = warnings.length > 0;
          return (
            <>
              <DialogScrollableBody>
                <FieldGroup>
                  <Field data-invalid={blocked}>
                    <FieldLabel htmlFor="object-tags">Tags</FieldLabel>
                    <Textarea
                      aria-describedby={blocked ? TAGS_ERROR_ID : undefined}
                      aria-invalid={blocked}
                      aria-label="Tags"
                      id="object-tags"
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        const tags = event.currentTarget.value;
                        field.handleChange(tags);
                        setDialog({ ...dialog, error: undefined, tags });
                      }}
                    />
                    <FieldError
                      errors={warnings.map((message) => ({ message }))}
                      id={TAGS_ERROR_ID}
                    />
                  </Field>
                </FieldGroup>
              </DialogScrollableBody>
              <DialogFormFooter>
                <DialogFormCancelButton disabled={isSubmitting} />
                <form.Subscribe
                  selector={(state) => [state.canSubmit, state.isSubmitting] as const}
                >
                  {([canSubmit, isSubmitting]) => (
                    <Button
                      aria-label={isSubmitting ? "Saving tags" : "Save Tags"}
                      disabled={blocked || !canSubmit || isSubmitting}
                      type="submit"
                    >
                      {isSubmitting ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <Check data-icon="inline-start" />
                      )}
                      {isSubmitting ? "Saving" : "Save"}
                    </Button>
                  )}
                </form.Subscribe>
              </DialogFormFooter>
            </>
          );
        }}
      </form.Field>
    </form>
  );
}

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

function tagDialogFormValues(tags: string): TagDialogFormValues {
  return { tags };
}
