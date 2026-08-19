import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { type ReactElement } from "react";
import { type ObjectRow, type RemoteConflictPolicy } from "../../../../shared/types.js";
import { type RenameDialogState } from "../../state/dialogStore.js";
import { DescriptionList } from "../DescriptionList.js";
import { PreviewItemList } from "../PreviewItemList.js";
import { Alert, AlertDescription } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { Spinner } from "../ui/spinner.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { SingleObjectRenameNameField } from "./SingleObjectRenameNameField.js";
import { isRenameDisabled } from "./renameDialogSubmitState.js";
import { singleObjectRenameDestinationKey } from "./singleObjectRenameState.js";
import {
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
  renameDialogWithFormValues,
} from "./useRenameDialogForm.js";

interface SingleObjectRenameDialogProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
  singleObject: ObjectRow;
}

export function SingleObjectRenameDialog({
  dialog,
  form,
  onFieldChange,
  singleObject,
}: SingleObjectRenameDialogProps): ReactElement {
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
          <DialogTitle>Rename File</DialogTitle>
          <DialogDescription className="sr-only">
            Choose a new name and how to handle an existing object.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <SingleObjectRenameSummary dialog={dialog} singleObject={singleObject} />
        <SingleObjectRenameFields dialog={dialog} form={form} onFieldChange={onFieldChange} />
        <SingleObjectRenameOverwriteWarning dialog={dialog} singleObject={singleObject} />
      </DialogScrollableBody>
      <DialogFormFooter>
        <DialogFormCancelButton disabled={isSubmitting} />
        <form.Subscribe
          selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
        >
          {([values, canSubmit, isSubmitting]) => (
            <Button
              aria-label={isSubmitting ? "Renaming file" : "Rename file"}
              disabled={
                !canSubmit ||
                isSubmitting ||
                isRenameDisabled(renameDialogWithFormValues(dialog, values))
              }
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" />
              )}
              {isSubmitting ? "Renaming" : "Rename"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFormFooter>
    </form>
  );
}

interface SingleObjectRenameFieldsProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameFields({
  dialog,
  form,
  onFieldChange,
}: SingleObjectRenameFieldsProps): ReactElement {
  return (
    <FieldGroup>
      <SingleObjectRenameNameField dialog={dialog} form={form} onFieldChange={onFieldChange} />
      <SingleObjectRenameConflictPolicyField form={form} onFieldChange={onFieldChange} />
    </FieldGroup>
  );
}

interface SingleObjectRenameConflictPolicyFieldProps {
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function SingleObjectRenameConflictPolicyField({
  form,
  onFieldChange,
}: SingleObjectRenameConflictPolicyFieldProps): ReactElement {
  return (
    <form.Field name="remoteConflictPolicy">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="single-object-rename-conflict-policy">
            Remote conflict policy
          </FieldLabel>
          <NativeSelect
            aria-label="Remote conflict policy"
            id="single-object-rename-conflict-policy"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const remoteConflictPolicy = event.currentTarget.value as RemoteConflictPolicy;
              field.handleChange(remoteConflictPolicy);
              onFieldChange("remoteConflictPolicy", remoteConflictPolicy);
            }}
          >
            <NativeSelectOption value="cancel">Cancel if the name exists</NativeSelectOption>
            <NativeSelectOption value="skip">Skip if the name exists</NativeSelectOption>
            <NativeSelectOption value="overwrite">Overwrite existing object</NativeSelectOption>
          </NativeSelect>
        </Field>
      )}
    </form.Field>
  );
}

interface SingleObjectRenameOverwriteWarningProps {
  dialog: RenameDialogState;
  singleObject: ObjectRow;
}

export function SingleObjectRenameOverwriteWarning({
  dialog,
  singleObject,
}: SingleObjectRenameOverwriteWarningProps): ReactElement | null {
  if (dialog.remoteConflictPolicy !== "overwrite") {
    return null;
  }

  return (
    <Alert variant="destructive">
      <AlertDescription>
        Overwrite policy may replace this object:
        <PreviewItemList
          aria-label="Object that may be overwritten"
          items={[singleObjectRenameDestinationKey(dialog, singleObject)]}
        />
      </AlertDescription>
    </Alert>
  );
}

interface SingleObjectRenameSummaryProps {
  dialog: RenameDialogState;
  singleObject: ObjectRow;
}

export function SingleObjectRenameSummary({
  dialog,
  singleObject,
}: SingleObjectRenameSummaryProps): ReactElement {
  return (
    <DescriptionList
      items={[
        { label: "Current key", value: singleObject.key },
        { label: "Folder", value: dialog.source.prefix || "Bucket root" },
      ]}
    />
  );
}
