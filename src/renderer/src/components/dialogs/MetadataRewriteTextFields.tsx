import type { ReactElement } from "react";
import { Input } from "../ui/input.js";
import type {
  MetadataRewriteFormApi,
  MetadataRewriteFormValues,
} from "./useMetadataRewriteForm.js";

type MetadataTextFieldName = Exclude<keyof MetadataRewriteFormValues, "userMetadata">;

const METADATA_TEXT_FIELDS: ReadonlyArray<{
  label: string;
  name: MetadataTextFieldName;
}> = [
  { label: "Content type", name: "contentType" },
  { label: "Content disposition", name: "contentDisposition" },
  { label: "Content encoding", name: "contentEncoding" },
  { label: "Cache control", name: "cacheControl" },
];

interface MetadataRewriteTextFieldsProps {
  form: MetadataRewriteFormApi;
  updateField<K extends MetadataTextFieldName>(name: K, value: MetadataRewriteFormValues[K]): void;
}

export function MetadataRewriteTextFields({
  form,
  updateField,
}: MetadataRewriteTextFieldsProps): ReactElement {
  return (
    <>
      {METADATA_TEXT_FIELDS.map(({ label, name }) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Input
              aria-label={label}
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const value = event.currentTarget.value;
                field.handleChange(value);
                updateField(name, value);
              }}
            />
          )}
        </form.Field>
      ))}
    </>
  );
}
