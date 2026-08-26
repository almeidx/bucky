import { useForm, useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { type ReactElement, useEffect } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { DescriptionList } from "../DescriptionList.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Spinner } from "../ui/spinner.js";
import { Textarea } from "../ui/textarea.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import type { ActiveDialogState } from "./DialogRenderer.types.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { tagDialogHasChanges, tagDialogWarnings } from "./tagDialogState.js";

const TAGS_ERROR_ID = "object-tags-error";
const TAGS_DESCRIPTION_ID = "object-tags-description";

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
          <DialogTitle>Edit tags</DialogTitle>
          <DialogDescription>
            Update this object&apos;s S3 tags without rewriting it.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <form.Field name="tags">
        {(field) => {
          const warnings = tagDialogWarnings(field.state.value);
          const blocked = warnings.length > 0;
          const hasChanges = tagDialogHasChanges(field.state.value, dialog.original);
          return (
            <>
              <DialogScrollableBody>
                <DescriptionList
                  emphasis="value"
                  items={[
                    {
                      label: "Object",
                      value: <span className="min-w-0 max-w-full break-words">{dialog.key}</span>,
                    },
                  ]}
                />
                <FieldGroup>
                  <Field data-disabled={isSubmitting || undefined} data-invalid={blocked}>
                    <FieldLabel htmlFor="object-tags">Tags</FieldLabel>
                    <Textarea
                      aria-describedby={
                        blocked ? `${TAGS_DESCRIPTION_ID} ${TAGS_ERROR_ID}` : TAGS_DESCRIPTION_ID
                      }
                      aria-invalid={blocked}
                      aria-label="Tags"
                      disabled={isSubmitting}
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
                    <FieldDescription id={TAGS_DESCRIPTION_ID}>
                      One per line as key=value. Empty values are allowed.
                    </FieldDescription>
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
                      disabled={blocked || !hasChanges || !canSubmit || isSubmitting}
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

function useTagDialogForm({ confirmTags, tags }: UseTagDialogFormOptions) {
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
