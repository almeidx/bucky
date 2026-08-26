import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { useRef, type ReactElement } from "react";
import { escapeKeyForDisplay } from "../../../../shared/modelObjectRows.js";
import type { ObjectRow, RemoteConflictPolicy } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { DescriptionList } from "../DescriptionList.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldGroup, FieldTitle } from "../ui/field.js";
import { Spinner } from "../ui/spinner.js";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group.js";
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
  const pendingFocusRef = useRef<HTMLHeadingElement>(null);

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
        pendingFocusRef.current?.focus();
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle ref={pendingFocusRef} tabIndex={-1}>
            Rename File
          </DialogTitle>
          <DialogDescription>
            S3 renames copy to the new key, then delete the original.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <SingleObjectRenameSummary dialog={dialog} singleObject={singleObject} />
        <SingleObjectRenameFields
          dialog={dialog}
          disabled={isSubmitting}
          form={form}
          onFieldChange={onFieldChange}
        />
        <SingleObjectRenameOverwriteWarning dialog={dialog} />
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
  disabled: boolean;
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

function SingleObjectRenameFields({
  disabled,
  dialog,
  form,
  onFieldChange,
}: SingleObjectRenameFieldsProps): ReactElement {
  return (
    <FieldGroup>
      <SingleObjectRenameNameField
        disabled={disabled}
        dialog={dialog}
        form={form}
        onFieldChange={onFieldChange}
      />
      <SingleObjectRenameConflictPolicyField
        disabled={disabled}
        form={form}
        onFieldChange={onFieldChange}
      />
    </FieldGroup>
  );
}

interface SingleObjectRenameConflictPolicyFieldProps {
  disabled: boolean;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

function SingleObjectRenameConflictPolicyField({
  disabled,
  form,
  onFieldChange,
}: SingleObjectRenameConflictPolicyFieldProps): ReactElement {
  return (
    <form.Field name="remoteConflictPolicy">
      {(field) => (
        <Field data-disabled={disabled}>
          <FieldTitle id="single-object-rename-conflict-policy-label">
            If the new key exists
          </FieldTitle>
          <ToggleGroup
            aria-labelledby="single-object-rename-conflict-policy-label"
            className="w-full"
            disabled={disabled}
            value={[singleObjectConflictChoice(field.state.value)]}
            variant="outline"
            onBlur={field.handleBlur}
            onValueChange={(values) => {
              const remoteConflictPolicy = values[0];
              if (remoteConflictPolicy !== "cancel" && remoteConflictPolicy !== "overwrite") {
                return;
              }
              field.handleChange(remoteConflictPolicy);
              onFieldChange("remoteConflictPolicy", remoteConflictPolicy);
            }}
          >
            <ToggleGroupItem className="min-w-0 flex-1" value="cancel">
              Cancel rename
            </ToggleGroupItem>
            <ToggleGroupItem className="min-w-0 flex-1" value="overwrite">
              Replace existing
            </ToggleGroupItem>
          </ToggleGroup>
        </Field>
      )}
    </form.Field>
  );
}

interface SingleObjectRenameOverwriteWarningProps {
  dialog: RenameDialogState;
}

function SingleObjectRenameOverwriteWarning({
  dialog,
}: SingleObjectRenameOverwriteWarningProps): ReactElement | null {
  if (dialog.remoteConflictPolicy !== "overwrite") {
    return null;
  }

  return (
    <Alert variant="destructive">
      <AlertTitle>Existing object may be replaced</AlertTitle>
      <AlertDescription>Overwrite replaces any object already at the new key.</AlertDescription>
    </Alert>
  );
}

interface SingleObjectRenameSummaryProps {
  dialog: RenameDialogState;
  singleObject: ObjectRow;
}

function SingleObjectRenameSummary({
  dialog,
  singleObject,
}: SingleObjectRenameSummaryProps): ReactElement {
  return (
    <DescriptionList
      emphasis="value"
      items={[
        {
          label: "Current key → new key",
          value: (
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="break-all">{escapeKeyForDisplay(singleObject.key)}</span>
              <span aria-hidden="true">→</span>
              <span className="break-all">
                {escapeKeyForDisplay(singleObjectRenameDestinationKey(dialog, singleObject))}
              </span>
            </span>
          ),
        },
      ]}
    />
  );
}

function singleObjectConflictChoice(policy: RemoteConflictPolicy): "cancel" | "overwrite" {
  return policy === "overwrite" ? "overwrite" : "cancel";
}
