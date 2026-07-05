import type { ReactElement } from "react";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { Input } from "../ui/input.js";
import { isDialogSubmitEvent } from "./renameDialogSubmit.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import {
  renameDialogWithFormValues,
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
} from "./useRenameDialogForm.js";

interface SingleObjectRenameNameFieldProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameNameField({
  dialog,
  form,
  onFieldChange,
}: SingleObjectRenameNameFieldProps): ReactElement {
  return (
    <label className="rename-file-field" htmlFor="single-object-rename-name">
      <span>New name</span>
      <form.Field name="singleObjectName">
        {(field) => (
          <Input
            aria-label="New file name"
            // eslint-disable-next-line jsx-a11y/no-autofocus -- Opening the focused rename dialog should select the editable filename immediately.
            autoFocus
            id="single-object-rename-name"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const singleObjectName = event.currentTarget.value;
              field.handleChange(singleObjectName);
              onFieldChange("singleObjectName", singleObjectName);
            }}
            onKeyDown={(event) => {
              if (
                isDialogSubmitEvent(event) &&
                !isRenameDisabled(renameDialogWithFormValues(dialog, form.state.values))
              ) {
                event.preventDefault();
                void form.handleSubmit();
              }
            }}
          />
        )}
      </form.Field>
    </label>
  );
}
