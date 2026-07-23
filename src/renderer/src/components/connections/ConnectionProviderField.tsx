import type { ReactElement } from "react";
import { PROVIDER_TEMPLATES } from "../../../../shared/providers.js";
import { Field, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionProviderFieldProps {
  form: ConnectionFormApi;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): void;
}

export function ConnectionProviderField({
  form,
  applyProviderTemplate,
}: ConnectionProviderFieldProps): ReactElement {
  return (
    <form.Field name="provider">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="connection-provider">Provider</FieldLabel>
          <NativeSelect
            aria-label="Provider"
            id="connection-provider"
            name={field.name}
            value={field.state.value}
            onChange={(event) => {
              const nextProvider = event.currentTarget.value as ConnectionFormValues["provider"];
              field.handleChange(nextProvider);
              applyProviderTemplate(nextProvider);
            }}
          >
            {PROVIDER_TEMPLATES.map((template) => (
              <NativeSelectOption key={template.id} value={template.id}>
                {template.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
    </form.Field>
  );
}
