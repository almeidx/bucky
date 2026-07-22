import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { normalizeManualBucketName } from "./dialogHelpers.js";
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
      {(field) => {
        const invalid = field.state.meta.isTouched && !normalizeManualBucketName(field.state.value);

        return (
          <Field data-invalid={invalid}>
            <FieldLabel htmlFor="manual-bucket-name">Bucket name</FieldLabel>
            <Input
              aria-invalid={invalid}
              aria-label="Manual bucket name"
              id="manual-bucket-name"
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
          </Field>
        );
      }}
    </form.Field>
  );
}
