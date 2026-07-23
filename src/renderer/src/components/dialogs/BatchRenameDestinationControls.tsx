import type { ReactElement } from "react";
import type { RemoteConflictPolicy } from "../../../../shared/types.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import type { RenameDialogFormApi, RenameDialogFormFieldChange } from "./useRenameDialogForm.js";

interface BatchRenameDestinationControlsProps {
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function BatchRenameDestinationControls({
  form,
  onFieldChange,
}: BatchRenameDestinationControlsProps): ReactElement {
  return (
    <FieldGroup>
      <form.Field name="destinationBucket">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="batch-rename-destination-bucket">Destination bucket</FieldLabel>
            <Input
              aria-label="Destination bucket"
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
          </Field>
        )}
      </form.Field>
      <form.Field name="destinationPrefix">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="batch-rename-destination-prefix">Destination prefix</FieldLabel>
            <Input
              aria-label="Destination prefix"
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
          </Field>
        )}
      </form.Field>
      <form.Field name="remoteConflictPolicy">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="batch-rename-remote-conflict-policy">
              Remote conflict policy
            </FieldLabel>
            <NativeSelect
              aria-label="Remote conflict policy"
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
