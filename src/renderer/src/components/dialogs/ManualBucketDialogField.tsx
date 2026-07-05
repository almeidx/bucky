import type { ReactElement } from "react";
import { Input } from "../ui/input.js";
import type { ManualBucketDialogFormApi } from "./useManualBucketDialogForm.js";

interface ManualBucketDialogFieldProps {
  form: ManualBucketDialogFormApi;
  onBucketChange(bucket: string): void;
}

export function ManualBucketDialogField({
  form,
  onBucketChange,
}: ManualBucketDialogFieldProps): ReactElement {
  return (
    <form.Field name="bucket">
      {(field) => (
        <Input
          aria-label="Manual bucket name"
          name={field.name}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => {
            const bucket = event.currentTarget.value;
            field.handleChange(bucket);
            onBucketChange(bucket);
          }}
          placeholder="bucket-name"
        />
      )}
    </form.Field>
  );
}
