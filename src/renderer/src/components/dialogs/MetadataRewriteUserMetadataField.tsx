import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { Textarea } from "../ui/textarea.js";
import type { MetadataRewriteFormApi } from "./useMetadataRewriteForm.js";

const USER_METADATA_FIELD_ID = "metadata-rewrite-user-metadata";

interface MetadataRewriteUserMetadataFieldProps {
  form: MetadataRewriteFormApi;
  updateUserMetadata(value: string): void;
}

export function MetadataRewriteUserMetadataField({
  form,
  updateUserMetadata,
}: MetadataRewriteUserMetadataFieldProps): ReactElement {
  return (
    <form.Field name="userMetadata">
      {(field) => (
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor={USER_METADATA_FIELD_ID}>User metadata</FieldLabel>
          <Textarea
            aria-label="User metadata"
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
        </Field>
      )}
    </form.Field>
  );
}
