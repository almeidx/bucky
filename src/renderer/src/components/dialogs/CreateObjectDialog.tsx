import { useState, type ReactElement } from "react";
import { FilePlus2, FolderPlus } from "lucide-react";
import { createObjectNameError } from "../../../../shared/model.js";
import { isSameDialogSource } from "../../utils/appHelpers.js";
import type { CreateObjectDialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { Spinner } from "../ui/spinner.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";

const CREATE_OBJECT_NAME_ERROR_ID = "create-object-name-error";
const CREATE_OBJECT_NAME_DESCRIPTION_ID = "create-object-name-description";

export function CreateObjectDialog({
  confirmCreateObject,
  dialog,
  setDialog,
}: {
  confirmCreateObject(): Promise<void>;
  dialog: CreateObjectDialogState;
  setDialog(update: DialogStateUpdater): void;
}): ReactElement {
  const [touched, setTouched] = useState(false);
  const { pending, run } = usePendingDialogAction(confirmCreateObject);
  const validationError = createObjectNameError(
    dialog.name,
    dialog.source.prefix,
    dialog.objectKind,
  );
  const invalid = Boolean(validationError && (touched || dialog.name.length > 0));
  const folder = dialog.objectKind === "folder";
  const title = folder ? "New Folder" : "New Text File";
  const Icon = folder ? FolderPlus : FilePlus2;

  return (
    <form
      aria-busy={pending}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (pending || validationError) {
          event.currentTarget.querySelector<HTMLInputElement>("#create-object-name")?.focus();
          return;
        }
        void run();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {folder
              ? "Create an empty S3 folder marker in the current location without replacing an existing object."
              : "Create an empty plain-text object in the current location without replacing an existing object."}
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <FieldGroup>
          <Field data-invalid={invalid} data-disabled={pending || undefined}>
            <FieldLabel htmlFor="create-object-name">
              {folder ? "Folder name" : "File name"}
            </FieldLabel>
            <Input
              aria-describedby={
                invalid ? CREATE_OBJECT_NAME_ERROR_ID : CREATE_OBJECT_NAME_DESCRIPTION_ID
              }
              aria-invalid={invalid}
              disabled={pending}
              id="create-object-name"
              name="name"
              placeholder={folder ? "notes" : "notes.txt"}
              value={dialog.name}
              onBlur={() => setTouched(true)}
              onChange={(event) => {
                const name = event.currentTarget.value;
                setDialog((current) =>
                  current.kind === "create-object" &&
                  isSameDialogSource(current.source, dialog.source)
                    ? { ...current, name, error: undefined }
                    : current,
                );
              }}
            />
            {invalid ? (
              <FieldError id={CREATE_OBJECT_NAME_ERROR_ID}>{validationError}</FieldError>
            ) : (
              <FieldDescription id={CREATE_OBJECT_NAME_DESCRIPTION_ID}>
                {folder
                  ? "The stored key ends in / and appears as a navigable folder."
                  : "The stored key has no trailing slash and starts with zero bytes."}
              </FieldDescription>
            )}
          </Field>
        </FieldGroup>
      </DialogScrollableBody>
      <DialogFormFooter>
        <DialogFormCancelButton disabled={pending} />
        <Button
          aria-label={pending ? `Creating ${folder ? "folder" : "text file"}` : title}
          disabled={pending || Boolean(validationError)}
          type="submit"
        >
          {pending ? <Spinner data-icon="inline-start" /> : <Icon data-icon="inline-start" />}
          {pending ? "Creating" : "Create"}
        </Button>
      </DialogFormFooter>
    </form>
  );
}
