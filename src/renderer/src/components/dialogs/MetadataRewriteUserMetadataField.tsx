import type { ReactElement } from "react";
import { Textarea } from "../ui/textarea.js";
import type { MetadataRewriteFormApi } from "./useMetadataRewriteForm.js";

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
        <Textarea
          aria-label="User metadata"
          name={field.name}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => {
            const value = event.currentTarget.value;
            field.handleChange(value);
            updateUserMetadata(value);
          }}
        />
      )}
    </form.Field>
  );
}
