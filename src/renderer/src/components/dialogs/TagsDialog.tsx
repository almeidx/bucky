import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { ActiveDialogState } from "./DialogRenderer.types.js";
import { tagDialogWarnings } from "./tagDialogState.js";
import { useTagDialogForm } from "./useTagDialogForm.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { AppButton } from "../ui/AppButton.js";
import { Textarea } from "../ui/textarea.js";

interface TagsDialogProps {
  dialog: Extract<ActiveDialogState, { kind: "tags" }>;
  setDialog(value: DialogStateUpdater): void;
  confirmTags(): Promise<void>;
}

export function TagsDialog({ dialog, setDialog, confirmTags }: TagsDialogProps): ReactElement {
  const form = useTagDialogForm({ confirmTags, tags: dialog.tags });

  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Tags</h2>
      <p>
        Tags are written in place with S3 object tagging. This does not rewrite the object or change
        the ETag.
      </p>
      <form.Field name="tags">
        {(field) => {
          const warnings = tagDialogWarnings(field.state.value);
          const blocked = warnings.length > 0;
          return (
            <>
              <Textarea
                aria-label="Tags"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const tags = event.currentTarget.value;
                  field.handleChange(tags);
                  setDialog({ ...dialog, tags });
                }}
              />
              {warnings.map((warning) => (
                <p className="danger" key={warning}>
                  {warning}
                </p>
              ))}
              <AppButton aria-label="Save Tags" disabled={blocked} type="submit">
                <Check />
                Save
              </AppButton>
            </>
          );
        }}
      </form.Field>
    </form>
  );
}
