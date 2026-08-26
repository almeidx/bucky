import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import type {
  MetadataRewriteFormApi,
  MetadataRewriteFormValues,
} from "./useMetadataRewriteForm.js";

type MetadataTextFieldName = Exclude<keyof MetadataRewriteFormValues, "userMetadata">;

const METADATA_TEXT_FIELDS: ReadonlyArray<{
  id: string;
  label: string;
  name: MetadataTextFieldName;
}> = [
  { id: "metadata-rewrite-content-type", label: "Content type", name: "contentType" },
  {
    id: "metadata-rewrite-content-disposition",
    label: "Content disposition",
    name: "contentDisposition",
  },
  {
    id: "metadata-rewrite-content-encoding",
    label: "Content encoding",
    name: "contentEncoding",
  },
  { id: "metadata-rewrite-cache-control", label: "Cache control", name: "cacheControl" },
];

interface MetadataRewriteTextFieldsProps {
  disabled: boolean;
  form: MetadataRewriteFormApi;
  updateField<K extends MetadataTextFieldName>(name: K, value: MetadataRewriteFormValues[K]): void;
}

export function MetadataRewriteTextFields({
  disabled,
  form,
  updateField,
}: MetadataRewriteTextFieldsProps): ReactElement {
  return (
    <>
      {METADATA_TEXT_FIELDS.map(({ id, label, name }) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Field data-disabled={disabled || undefined}>
              <FieldLabel htmlFor={id}>{label}</FieldLabel>
              <Input
                aria-label={label}
                disabled={disabled}
                id={id}
                name={field.name}
                type="text"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  field.handleChange(value);
                  updateField(name, value);
                }}
              />
            </Field>
          )}
        </form.Field>
      ))}
    </>
  );
}
