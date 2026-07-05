import type { ReactElement } from "react";
import type { RemoteConflictPolicy } from "../../../../shared/types.js";
import { Input } from "../ui/input.js";
import { NativeSelect } from "../ui/native-select.js";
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
    <>
      <form.Field name="destinationBucket">
        {(field) => (
          <Input
            aria-label="Destination bucket"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const destinationBucket = event.currentTarget.value;
              field.handleChange(destinationBucket);
              onFieldChange("destinationBucket", destinationBucket);
            }}
          />
        )}
      </form.Field>
      <form.Field name="destinationPrefix">
        {(field) => (
          <Input
            aria-label="Destination prefix"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const destinationPrefix = event.currentTarget.value;
              field.handleChange(destinationPrefix);
              onFieldChange("destinationPrefix", destinationPrefix);
            }}
          />
        )}
      </form.Field>
      <form.Field name="remoteConflictPolicy">
        {(field) => (
          <NativeSelect
            aria-label="Remote conflict policy"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const remoteConflictPolicy = event.currentTarget.value as RemoteConflictPolicy;
              field.handleChange(remoteConflictPolicy);
              onFieldChange("remoteConflictPolicy", remoteConflictPolicy);
            }}
          >
            <option value="cancel">Cancel if a destination exists</option>
            <option value="skip">Skip existing destinations</option>
            <option value="overwrite">Overwrite existing destinations</option>
          </NativeSelect>
        )}
      </form.Field>
    </>
  );
}
