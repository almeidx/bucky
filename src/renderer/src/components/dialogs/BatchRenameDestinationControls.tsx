import { useStore } from "@tanstack/react-form";
import type { ReactElement } from "react";
import type { RemoteConflictPolicy } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import {
  batchRenameDestinationError,
  renameDestinationBucketError,
} from "./renameDialogSubmitState.js";
import { renameDialogWithFormValues } from "./useRenameDialogForm.js";
import type { RenameDialogFormApi, RenameDialogFormFieldChange } from "./useRenameDialogForm.js";

const DESTINATION_BUCKET_DESCRIPTION_ID = "batch-rename-destination-bucket-description";
const DESTINATION_BUCKET_ERROR_ID = "batch-rename-destination-bucket-error";
const DESTINATION_PREFIX_DESCRIPTION_ID = "batch-rename-destination-prefix-description";
const DESTINATION_PREFIX_ERROR_ID = "batch-rename-destination-prefix-error";

interface BatchRenameDestinationControlsProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function BatchRenameDestinationControls({
  dialog,
  form,
  onFieldChange,
}: BatchRenameDestinationControlsProps): ReactElement {
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const values = useStore(form.store, (state) => state.values);
  return (
    <FieldGroup>
      <form.Field name="destinationBucket">
        {(field) => {
          const error = renameDestinationBucketError(renameDialogWithFormValues(dialog, values));
          return (
            <Field data-disabled={isSubmitting} data-invalid={Boolean(error)}>
              <FieldLabel htmlFor="batch-rename-destination-bucket">Destination bucket</FieldLabel>
              <Input
                aria-describedby={`${DESTINATION_BUCKET_DESCRIPTION_ID}${error ? ` ${DESTINATION_BUCKET_ERROR_ID}` : ""}`}
                aria-invalid={Boolean(error)}
                aria-label="Destination bucket"
                disabled={isSubmitting}
                id="batch-rename-destination-bucket"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const destinationBucket = event.currentTarget.value;
                  field.handleChange(destinationBucket);
                  onFieldChange("destinationBucket", destinationBucket);
                }}
              />
              <FieldDescription id={DESTINATION_BUCKET_DESCRIPTION_ID}>
                Leave empty to use {dialog.source.bucket}.
              </FieldDescription>
              {error && <FieldError id={DESTINATION_BUCKET_ERROR_ID}>{error}</FieldError>}
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="destinationPrefix">
        {(field) => {
          const error = batchRenameDestinationError(renameDialogWithFormValues(dialog, values));
          return (
            <Field data-disabled={isSubmitting} data-invalid={Boolean(error)}>
              <FieldLabel htmlFor="batch-rename-destination-prefix">Destination prefix</FieldLabel>
              <Input
                aria-describedby={`${DESTINATION_PREFIX_DESCRIPTION_ID}${error ? ` ${DESTINATION_PREFIX_ERROR_ID}` : ""}`}
                aria-invalid={Boolean(error)}
                aria-label="Destination prefix"
                disabled={isSubmitting}
                id="batch-rename-destination-prefix"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const destinationPrefix = event.currentTarget.value;
                  field.handleChange(destinationPrefix);
                  onFieldChange("destinationPrefix", destinationPrefix);
                }}
              />
              <FieldDescription id={DESTINATION_PREFIX_DESCRIPTION_ID}>
                Keys are concatenated literally. End with / to place each object's relative key
                beneath this prefix.
              </FieldDescription>
              {error && <FieldError id={DESTINATION_PREFIX_ERROR_ID}>{error}</FieldError>}
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="remoteConflictPolicy">
        {(field) => (
          <Field data-disabled={isSubmitting}>
            <FieldLabel htmlFor="batch-rename-remote-conflict-policy">
              Remote conflict policy
            </FieldLabel>
            <NativeSelect
              aria-label="Remote conflict policy"
              disabled={isSubmitting}
              id="batch-rename-remote-conflict-policy"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const remoteConflictPolicy = event.currentTarget.value as RemoteConflictPolicy;
                field.handleChange(remoteConflictPolicy);
                onFieldChange("remoteConflictPolicy", remoteConflictPolicy);
              }}
            >
              <NativeSelectOption value="cancel">Cancel if a destination exists</NativeSelectOption>
              <NativeSelectOption value="skip">Skip existing destinations</NativeSelectOption>
              <NativeSelectOption value="overwrite">
                Overwrite existing destinations
              </NativeSelectOption>
            </NativeSelect>
          </Field>
        )}
      </form.Field>
    </FieldGroup>
  );
}
