import type { ReactElement } from "react";
import { Field, FieldError, FieldLabel } from "../ui/field.js";
import { Textarea } from "../ui/textarea.js";
import type { MetadataRewriteFormApi } from "./useMetadataRewriteForm.js";

const USER_METADATA_FIELD_ID = "metadata-rewrite-user-metadata";
const USER_METADATA_ERROR_ID = "metadata-rewrite-user-metadata-error";

interface MetadataRewriteUserMetadataFieldProps {
  disabled: boolean;
  form: MetadataRewriteFormApi;
  updateUserMetadata(value: string): void;
  warnings: readonly string[];
}

export function MetadataRewriteUserMetadataField({
  disabled,
  form,
  updateUserMetadata,
  warnings,
}: MetadataRewriteUserMetadataFieldProps): ReactElement {
  return (
    <form.Field name="userMetadata">
      {(field) => {
        const invalid = warnings.length > 0;
        return (
          <Field
            className="sm:col-span-2"
            data-disabled={disabled || undefined}
            data-invalid={invalid}
          >
            <FieldLabel htmlFor={USER_METADATA_FIELD_ID}>User metadata</FieldLabel>
            <Textarea
              aria-describedby={invalid ? USER_METADATA_ERROR_ID : undefined}
              aria-invalid={invalid}
              aria-label="User metadata"
              disabled={disabled}
              id={USER_METADATA_FIELD_ID}
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const value = event.currentTarget.value;
                field.handleChange(value);
                updateUserMetadata(value);
              }}
            />
            <FieldError
              errors={warnings.map((message) => ({ message }))}
              id={USER_METADATA_ERROR_ID}
            />
          </Field>
        );
      }}
    </form.Field>
  );
}
