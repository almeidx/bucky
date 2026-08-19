import type { ReactElement } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { manualBucketInputError } from "./dialogHelpers.js";
import type { ManualBucketDialogFormApi } from "./useManualBucketDialogForm.js";

interface ManualBucketDialogFieldProps {
  disabled?: boolean;
  form: ManualBucketDialogFormApi;
  onBucketChange(bucket: string): void;
}

const MANUAL_BUCKET_DESCRIPTION_ID = "manual-bucket-name-description";
const MANUAL_BUCKET_ERROR_ID = "manual-bucket-name-error";

export function ManualBucketDialogField({
  disabled = false,
  form,
  onBucketChange,
}: ManualBucketDialogFieldProps): ReactElement {
  return (
    <form.Field name="bucket">
      {(field) => {
        const error = manualBucketInputError(field.state.value);
        const invalid = field.state.meta.isTouched && Boolean(error);

        return (
          <Field data-disabled={disabled || undefined} data-invalid={invalid}>
            <FieldLabel htmlFor="manual-bucket-name">Bucket name</FieldLabel>
            <Input
              aria-describedby={
                invalid
                  ? `${MANUAL_BUCKET_DESCRIPTION_ID} ${MANUAL_BUCKET_ERROR_ID}`
                  : MANUAL_BUCKET_DESCRIPTION_ID
              }
              aria-invalid={invalid}
              disabled={disabled}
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
            <FieldDescription id={MANUAL_BUCKET_DESCRIPTION_ID}>
              Enter a bucket name or s3://bucket/path; only the bucket is pinned.
            </FieldDescription>
            {invalid && <FieldError id={MANUAL_BUCKET_ERROR_ID}>{error}</FieldError>}
          </Field>
        );
      }}
    </form.Field>
  );
}
